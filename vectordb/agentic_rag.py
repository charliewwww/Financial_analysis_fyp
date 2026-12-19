"""
Multi-Hop Agentic RAG Orchestrator for MarketPulse.

Decomposes ticker research into 4 evidence pillars:
  1. `catalysts_news`       — Hybrid BM25+ & Dense Vector RRF over news + dense_hits
  2. `filings_fundamentals` — VectifyAI-style PageIndex tree navigation over SEC filings
  3. `episodic_memory`      — Multi-tier AgentMemoryStore recall (strictly honoring `as_of_date`)
  4. `supply_chain_risk`    — Cross-source search over BOTH filings (PageIndex) and news

Includes a deterministic Coverage Grader and automatic 2nd-Hop Query Reformulator:
whenever a pillar scores < 0.4 coverage (e.g., < 2 relevant items or weak top relevance),
the orchestrator automatically reformulates the query with English + CJK company aliases
(`company_names_for(ticker)`) and pillar-specific financial synonyms, then executes Hop #2.

Pure Python 3.12 stdlib + sibling `vectordb` modules (zero external API calls, 100% offline).
"""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from typing import Any
from urllib.parse import urlsplit

from vectordb.hybrid_retriever import (
    canonical_title,
    canonical_url,
    hybrid_search,
    parse_date,
    tokenize_hybrid,
)
from vectordb.memory_store import AgentMemoryStore
from vectordb.page_index import PageIndexTree, build_page_index_from_filing


# ── Constants & Synonyms ───────────────────────────────────────────

COVERAGE_THRESHOLD = 0.4

_PILLAR_SYNONYMS: dict[str, str] = {
    "catalysts_news": (
        "earnings guidance margin backlog revenue beat upgrade product launch demand orders"
    ),
    "filings_fundamentals": (
        "earnings guidance margin backlog gross margin operating income segment revenue "
        "data center cash flow capital expenditure liquidity"
    ),
    "episodic_memory": (
        "thesis catalyst risk valuation margin guidance earnings invalidation lesson"
    ),
    "supply_chain_risk": (
        "risk factors litigation export controls tariff supplier customer wafer capacity "
        "foundry packaging concentration competitor gross margin"
    ),
}

_CJK_FINANCIAL_SYNONYMS: dict[str, str] = {
    "catalysts_news": "業績 盈利 營收 指引 增長 業務 收入 利潤",
    "filings_fundamentals": "業績 營收 毛利率 經營利潤 現金流 資本開支",
    "episodic_memory": "業績 估值 風險 催化 利潤",
    "supply_chain_risk": "供應鏈 風險 出口管制 監管 競爭 客戶 供應商 產能",
}

# Offline fallback alias table used only if `utils.numerical_validator` is unavailable
_FALLBACK_COMPANY_NAMES: dict[str, list[str]] = {
    "NVDA": ["NVIDIA", "Nvidia"],
    "TSM": ["TSMC", "Taiwan Semiconductor"],
    "AMD": ["Advanced Micro"],
    "INTC": ["Intel"],
    "AVGO": ["Broadcom"],
    "QCOM": ["Qualcomm"],
    "ASML": ["ASML"],
    "MU": ["Micron"],
    "MRVL": ["Marvell"],
    "ARM": ["Arm Holdings"],
    "SMCI": ["Super Micro", "Supermicro"],
    "MSFT": ["Microsoft"],
    "GOOGL": ["Google", "Alphabet"],
    "META": ["Meta Platforms", "Facebook"],
    "AMZN": ["Amazon"],
    "AAPL": ["Apple"],
    "TSLA": ["Tesla"],
    "ORCL": ["Oracle"],
    "PLTR": ["Palantir"],
    "RKLB": ["Rocket Lab"],
    "0700.HK": ["Tencent", "騰訊", "腾讯"],
    "9988.HK": ["Alibaba", "阿里巴巴"],
    "1299.HK": ["AIA", "友邦"],
    "0005.HK": ["HSBC", "滙豐", "汇丰"],
    "3690.HK": ["Meituan", "美團", "美团"],
    "1810.HK": ["Xiaomi", "小米"],
    "0388.HK": ["HKEX", "港交所"],
    "1211.HK": ["BYD", "比亞迪", "比亚迪"],
    "0941.HK": ["China Mobile", "中國移動", "中移動"],
    "0981.HK": ["SMIC", "中芯國際", "中芯国际"],
    "9618.HK": ["JD.com", "京東", "京东"],
    "9888.HK": ["Baidu", "百度"],
}

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?。！？])\s+|\n+")


# ── Dataclasses ────────────────────────────────────────────────────

@dataclass
class EvidencePillarResult:
    """Retrieval output and coverage metadata for a single research pillar."""

    pillar: str
    query: str
    reformulated_query: str
    hop_count: int
    coverage_score: float
    items: list[dict[str, Any]] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AgenticEvidenceBundle:
    """Unified, deduplicated, citation-numbered evidence pack across all 4 pillars."""

    ticker: str
    as_of_date: str
    pillars: list[EvidencePillarResult] = field(default_factory=list)
    evidence_items: list[dict[str, Any]] = field(default_factory=list)
    stats: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "ticker": self.ticker,
            "as_of_date": self.as_of_date,
            "pillars": [p.to_dict() for p in self.pillars],
            "evidence_items": list(self.evidence_items),
            "stats": dict(self.stats),
        }


# ── Main Orchestrator ──────────────────────────────────────────────

def run_agentic_rag(
    ticker: str,
    *,
    sector_name: str = "",
    sector_keywords: list[str] | None = None,
    articles: list[Any] | None = None,
    filings: list[dict[str, Any]] | None = None,
    dense_hits: list[dict[str, Any]] | None = None,
    memory_store: AgentMemoryStore | None = None,
    agent_name: str | None = None,
    as_of_date: str = "",
    max_items: int = 12,
) -> AgenticEvidenceBundle:
    """
    Execute 4-pillar Multi-Hop Agentic RAG with deterministic coverage grading
    and automatic 2nd-hop query reformulation.
    """
    ticker_u = str(ticker or "").strip().upper()
    cutoff_str = str(as_of_date or "").strip()
    cutoff_dt = parse_date(cutoff_str) if cutoff_str else None
    aliases = _get_company_names(ticker_u)

    kw_list = [str(k).strip() for k in (sector_keywords or []) if str(k).strip()]
    kw_str = " ".join(kw_list[:5])
    sec_str = str(sector_name or "").strip()

    # Prepare normalized news corpus & dense hits
    news_corpus = [_normalize_article(a, idx) for idx, a in enumerate(articles or [])]
    norm_dense = [_normalize_dense_hit(d, idx) for idx, d in enumerate(dense_hits or [])]
    has_news_source = bool(news_corpus or norm_dense)

    # Build PageIndex trees once for PIT-valid filings
    same_ticker_trees: list[PageIndexTree] = []
    cross_ticker_trees: list[PageIndexTree] = []
    for filing in filings or []:
        if not isinstance(filing, dict) or "error" in filing:
            continue
        f_date = parse_date(filing.get("date") or filing.get("published"))
        if cutoff_dt is not None and f_date is not None and f_date > cutoff_dt:
            continue  # Strictly enforce PIT zero-lookahead on filings
        tree = build_page_index_from_filing(filing)
        if not tree.all_pages():
            continue
        f_ticker = tree.ticker.upper()
        if not f_ticker or not ticker_u or f_ticker == ticker_u:
            same_ticker_trees.append(tree)
        else:
            # Keep cross-ticker supplier/peer filings only if they explicitly reference ticker_u
            if _tree_mentions_entity(tree, ticker_u, aliases):
                cross_ticker_trees.append(tree)

    all_supply_trees = same_ticker_trees + cross_ticker_trees
    has_filing_source = bool(same_ticker_trees)
    has_supply_source = bool(all_supply_trees or has_news_source)

    mem_stats = memory_store.stats() if memory_store is not None else {}
    has_memory_source = bool(
        memory_store is not None
        and (mem_stats.get("total_episodes", 0) > 0 or mem_stats.get("total_facts", 0) > 0)
    )

    second_hop_triggers = 0
    pillar_results: list[EvidencePillarResult] = []

    # ── Pillar 1: catalysts_news ──────────────────────────────
    q1 = _clean_query(f"{ticker_u} {sec_str} catalyst earnings guidance revenue growth {kw_str}")
    p1_items = _retrieve_news_pillar(
        q1,
        news_corpus=news_corpus,
        dense_hits=norm_dense,
        ticker=ticker_u,
        as_of_date=cutoff_str,
        pillar="catalysts_news",
        top_k=6,
    )
    p1_cov = _grade_coverage(p1_items, q1)
    p1_reform = ""
    p1_hops = 1
    if has_news_source and p1_cov < COVERAGE_THRESHOLD:
        p1_reform = _reformulate_query(ticker_u, aliases, "catalysts_news", sec_str, kw_list)
        hop2_items = _retrieve_news_pillar(
            p1_reform,
            news_corpus=news_corpus,
            dense_hits=norm_dense,
            ticker=ticker_u,
            as_of_date=cutoff_str,
            pillar="catalysts_news",
            top_k=6,
        )
        p1_items = _merge_pillar_items(p1_items, hop2_items, limit=6)
        p1_cov = _grade_coverage(p1_items, p1_reform)
        p1_hops = 2
        second_hop_triggers += 1

    pillar_results.append(
        EvidencePillarResult(
            pillar="catalysts_news",
            query=q1,
            reformulated_query=p1_reform,
            hop_count=p1_hops,
            coverage_score=round(p1_cov, 4),
            items=p1_items,
        )
    )

    # ── Pillar 2: filings_fundamentals ────────────────────────
    q2 = _clean_query(f"{ticker_u} revenue gross margin operating income guidance backlog cash flow")
    p2_items = _retrieve_filings_pillar(
        q2,
        trees=same_ticker_trees,
        pillar="filings_fundamentals",
        top_k=5,
    )
    p2_cov = _grade_coverage(p2_items, q2)
    p2_reform = ""
    p2_hops = 1
    if has_filing_source and p2_cov < COVERAGE_THRESHOLD:
        p2_reform = _reformulate_query(ticker_u, aliases, "filings_fundamentals", sec_str, kw_list)
        hop2_items = _retrieve_filings_pillar(
            p2_reform,
            trees=same_ticker_trees,
            pillar="filings_fundamentals",
            top_k=5,
        )
        p2_items = _merge_pillar_items(p2_items, hop2_items, limit=5)
        p2_cov = _grade_coverage(p2_items, p2_reform)
        p2_hops = 2
        second_hop_triggers += 1

    pillar_results.append(
        EvidencePillarResult(
            pillar="filings_fundamentals",
            query=q2,
            reformulated_query=p2_reform,
            hop_count=p2_hops,
            coverage_score=round(p2_cov, 4),
            items=p2_items,
        )
    )

    # ── Pillar 3: episodic_memory ─────────────────────────────
    q3 = _clean_query(f"{ticker_u} {sec_str} thesis catalyst risk valuation margin {kw_str}")
    p3_items = _retrieve_memory_pillar(
        memory_store,
        ticker=ticker_u,
        query=q3,
        agent_name=agent_name,
        as_of_date=cutoff_str,
    )
    p3_cov = _grade_coverage(p3_items, q3)
    p3_reform = ""
    p3_hops = 1
    if has_memory_source and p3_cov < COVERAGE_THRESHOLD:
        p3_reform = _reformulate_query(ticker_u, aliases, "episodic_memory", sec_str, kw_list)
        # On hop #2, broaden across desk analysts (agent_name=None) if single-agent recall was sparse
        hop2_items = _retrieve_memory_pillar(
            memory_store,
            ticker=ticker_u,
            query=p3_reform,
            agent_name=None,
            as_of_date=cutoff_str,
        )
        p3_items = _merge_pillar_items(p3_items, hop2_items, limit=6)
        p3_cov = _grade_coverage(p3_items, p3_reform)
        p3_hops = 2
        second_hop_triggers += 1

    pillar_results.append(
        EvidencePillarResult(
            pillar="episodic_memory",
            query=q3,
            reformulated_query=p3_reform,
            hop_count=p3_hops,
            coverage_score=round(p3_cov, 4),
            items=p3_items,
        )
    )

    # ── Pillar 4: supply_chain_risk ───────────────────────────
    q4 = _clean_query(
        f"{ticker_u} supply chain supplier customer competitor margin risk factor concentration"
    )
    p4_items = _retrieve_supply_chain_pillar(
        q4,
        trees=all_supply_trees,
        news_corpus=news_corpus,
        dense_hits=norm_dense,
        ticker=ticker_u,
        as_of_date=cutoff_str,
        top_k=6,
    )
    p4_cov = _grade_coverage(p4_items, q4)
    p4_reform = ""
    p4_hops = 1
    if has_supply_source and p4_cov < COVERAGE_THRESHOLD:
        p4_reform = _reformulate_query(ticker_u, aliases, "supply_chain_risk", sec_str, kw_list)
        hop2_items = _retrieve_supply_chain_pillar(
            p4_reform,
            trees=all_supply_trees,
            news_corpus=news_corpus,
            dense_hits=norm_dense,
            ticker=ticker_u,
            as_of_date=cutoff_str,
            top_k=6,
        )
        p4_items = _merge_pillar_items(p4_items, hop2_items, limit=6)
        p4_cov = _grade_coverage(p4_items, p4_reform)
        p4_hops = 2
        second_hop_triggers += 1

    pillar_results.append(
        EvidencePillarResult(
            pillar="supply_chain_risk",
            query=q4,
            reformulated_query=p4_reform,
            hop_count=p4_hops,
            coverage_score=round(p4_cov, 4),
            items=p4_items,
        )
    )

    # ── Global Deduplication, Balanced Ranking, & Citation IDs ──
    selected = _select_and_deduplicate(pillar_results, max_items=max(1, int(max_items or 12)))

    evidence_items: list[dict[str, Any]] = []
    for idx, item in enumerate(selected, start=1):
        entry = _finalize_evidence_item(item, cite_id=str(idx))
        evidence_items.append(entry)

    # ── Bundle Statistics ──────────────────────────────────────
    hybrid_count = sum(
        1 for it in evidence_items
        if it["retrieval_method"] in ("hybrid_rrf", "bm25", "dense")
    )
    page_index_count = sum(1 for it in evidence_items if it["retrieval_method"] == "page_index")
    episodic_count = sum(1 for it in evidence_items if it["retrieval_method"] == "episodic_memory")
    semantic_count = sum(1 for it in evidence_items if it["retrieval_method"] == "semantic_memory")

    total = len(evidence_items)
    if total > 0 and ticker_u:
        same_count = sum(1 for it in evidence_items if _item_matches_ticker(it, ticker_u, aliases))
        same_ticker_share = round(same_count / total, 4)
    else:
        same_ticker_share = 0.0

    stats: dict[str, Any] = {
        "hybrid_rrf": hybrid_count,
        "page_index": page_index_count,
        "episodic_memory": episodic_count,
        "semantic_memory": semantic_count,
        "second_hop_triggers": second_hop_triggers,
        "total_items": total,
        "same_ticker_share": same_ticker_share,
    }

    return AgenticEvidenceBundle(
        ticker=ticker_u,
        as_of_date=cutoff_str,
        pillars=pillar_results,
        evidence_items=evidence_items,
        stats=stats,
    )


# ── Prompt Formatter ───────────────────────────────────────────────

def format_agentic_evidence_for_prompt(
    bundle: AgenticEvidenceBundle,
    max_chars: int = 5500,
) -> str:
    """
    Render an `AgenticEvidenceBundle` into a crisp, scannable Markdown evidence pack
    showing numbered `[1]`, `[2]` citations, retrieval badges
    (`PageIndex · Item 7 · p.4`, `Hybrid RRF · Reuters`, `Episodic Memory`),
    and verbatim quotes.
    """
    if bundle is None or not bundle.evidence_items or max_chars <= 0:
        return ""

    st = bundle.stats or {}
    as_of_suffix = f" (as of {bundle.as_of_date[:10]})" if bundle.as_of_date else ""
    header_lines = [
        f"## AGENTIC EVIDENCE PACK — {bundle.ticker}{as_of_suffix}",
        (
            f"*{st.get('total_items', len(bundle.evidence_items))} verified items | "
            f"PageIndex: {st.get('page_index', 0)} · "
            f"Hybrid RRF: {st.get('hybrid_rrf', 0)} · "
            f"Episodic Memory: {st.get('episodic_memory', 0)} · "
            f"Semantic Memory: {st.get('semantic_memory', 0)} · "
            f"2nd-hop refinements: {st.get('second_hop_triggers', 0)}*"
        ),
        "",
    ]

    output_chunks: list[str] = ["\n".join(header_lines)]
    used_chars = len(output_chunks[0])

    for item in bundle.evidence_items:
        cid = item.get("cite_id", "?")
        badge = _format_retrieval_badge(item)
        title = str(item.get("title") or "Untitled Source").strip()
        pub = str(item.get("published") or "")[:10]
        url = str(item.get("url") or "").strip()
        sec_path = str(item.get("section_path") or "").strip()
        quote = str(item.get("quote") or "").strip()

        date_part = f" ({pub})" if (pub and pub not in title) else ""
        block_lines = [f"[{cid}] **[{badge}]** {title}{date_part}"]
        if sec_path and item.get("retrieval_method") == "page_index":
            page_num = item.get("page_number")
            p_suffix = f" (p.{page_num})" if page_num is not None else ""
            block_lines.append(f"  - Section: `{sec_path}`{p_suffix}")
        if quote:
            clean_quote = re.sub(r"\s+", " ", quote).strip()
            block_lines.append(f"  > \"{clean_quote}\"")
        if url:
            block_lines.append(f"  - URL: {url}")

        block = "\n".join(block_lines) + "\n"
        if used_chars + len(block) > max_chars:
            # Try fitting a compact single-line version if we have headroom
            remaining = max_chars - used_chars
            if remaining >= 120:
                compact = f"[{cid}] **[{badge}]** {title}{date_part}"
                if quote:
                    budget_q = max(40, remaining - len(compact) - 10)
                    compact += f" — \"{quote[:budget_q].rstrip()}...\""
                output_chunks.append(compact[:remaining])
            break
        output_chunks.append(block)
        used_chars += len(block)

    rendered = "\n".join(output_chunks).strip()
    if len(rendered) > max_chars:
        rendered = rendered[: max_chars - 3].rstrip() + "..."
    return rendered


# ── Pillar Retrieval Helpers ───────────────────────────────────────

def _retrieve_news_pillar(
    query: str,
    *,
    news_corpus: list[dict[str, Any]],
    dense_hits: list[dict[str, Any]],
    ticker: str,
    as_of_date: str,
    pillar: str,
    top_k: int,
) -> list[dict[str, Any]]:
    if not news_corpus and not dense_hits:
        return []
    hits = hybrid_search(
        query,
        corpus=news_corpus,
        dense_hits=dense_hits or None,
        ticker=ticker or None,
        as_of_date=as_of_date or None,
        top_k=top_k,
    )
    out: list[dict[str, Any]] = []
    for hit in hits:
        item = dict(hit)
        item["source_type"] = item.get("source_type") or "news"
        item["pillar"] = pillar
        item["url"] = str(item.get("url") or item.get("link") or "").strip()
        item["domain"] = item.get("domain") or _extract_domain(item["url"], item.get("source", ""))
        item["section_path"] = str(item.get("section_path") or "")
        item["page_number"] = item.get("page_number")
        if not item.get("quote"):
            body = str(
                item.get("condensed_summary")
                or item.get("raw_summary")
                or item.get("summary")
                or item.get("text")
                or item.get("title")
                or ""
            )
            item["quote"] = _extract_news_quote(body, query, target_chars=220)
        item["published"] = str(item.get("published") or item.get("date") or "")[:20]
        out.append(item)
    return out


def _retrieve_filings_pillar(
    query: str,
    *,
    trees: list[PageIndexTree],
    pillar: str,
    top_k: int,
) -> list[dict[str, Any]]:
    if not trees:
        return []
    gathered: list[dict[str, Any]] = []
    for tree in trees:
        for hit in tree.navigate(query, top_k=min(4, top_k)):
            item = dict(hit)
            item["source_type"] = "sec_filing"
            item["pillar"] = pillar
            item["url"] = str(item.get("source_url") or "").strip()
            item["domain"] = _extract_domain(item["url"], "sec.gov")
            item["source"] = f"SEC {item.get('filing_type') or 'Filing'}"
            item["retrieval_method"] = "page_index"
            gathered.append(item)
    gathered.sort(key=lambda h: float(h.get("score") or 0.0), reverse=True)
    return _dedupe_items(gathered)[:top_k]


def _retrieve_memory_pillar(
    memory_store: AgentMemoryStore | None,
    *,
    ticker: str,
    query: str,
    agent_name: str | None,
    as_of_date: str,
) -> list[dict[str, Any]]:
    if memory_store is None:
        return []
    _, records = memory_store.format_for_prompt(
        ticker,
        query=query,
        agent_name=agent_name,
        as_of_date=as_of_date or None,
    )
    out: list[dict[str, Any]] = []
    for rec in records:
        item = dict(rec)
        item["pillar"] = "episodic_memory"
        out.append(item)
    return out


def _retrieve_supply_chain_pillar(
    query: str,
    *,
    trees: list[PageIndexTree],
    news_corpus: list[dict[str, Any]],
    dense_hits: list[dict[str, Any]],
    ticker: str,
    as_of_date: str,
    top_k: int,
) -> list[dict[str, Any]]:
    filing_hits = _retrieve_filings_pillar(
        query,
        trees=trees,
        pillar="supply_chain_risk",
        top_k=max(2, top_k // 2),
    )
    news_hits = _retrieve_news_pillar(
        query,
        news_corpus=news_corpus,
        dense_hits=dense_hits,
        ticker=ticker,
        as_of_date=as_of_date,
        pillar="supply_chain_risk",
        top_k=max(2, top_k // 2 + 1),
    )

    # Interleave filing PageIndex hits and news Hybrid hits while preserving each channel's
    # exact `retrieval_method` provenance and normalizing cross-channel priority cleanly.
    combined: list[dict[str, Any]] = []
    max_len = max(len(filing_hits), len(news_hits))
    for i in range(max_len):
        if i < len(filing_hits):
            combined.append(filing_hits[i])
        if i < len(news_hits):
            combined.append(news_hits[i])

    return _dedupe_items(combined)[:top_k]


# ── Coverage Grading & Query Reformulation ─────────────────────────

def _grade_coverage(items: list[dict[str, Any]], query: str) -> float:
    """
    Deterministic scale-invariant coverage score in [0.0, 1.0].

    Guarantees `< 0.4` whenever:
      - fewer than 2 relevant items were retrieved, OR
      - top item lexical/score quality is weak.
    """
    if not items:
        return 0.0

    q_tokens = set(tokenize_hybrid(query))
    top_quality = 0.0

    for item in items[:3]:
        blob = " ".join(
            str(item.get(k) or "")
            for k in ("title", "section_path", "quote", "text", "summary")
        )
        b_tokens = set(tokenize_hybrid(blob))
        lex_overlap = (len(q_tokens & b_tokens) / max(1, len(q_tokens))) if q_tokens else 0.0

        method = str(item.get("retrieval_method") or "")
        raw_score = float(item.get("score") or 0.0)
        if method == "page_index":
            norm_score = min(1.0, raw_score / 0.55)
        elif method in ("episodic_memory", "semantic_memory"):
            norm_score = min(1.0, max(raw_score, lex_overlap))
        else:
            # Hybrid RRF scores are ~0.015–0.035; BM25 scores ~0.5–8.0
            bm25_raw = float(item.get("bm25_score") or 0.0)
            dense_raw = float(item.get("dense_score") or 0.0)
            if bm25_raw > 0:
                norm_score = min(1.0, bm25_raw / 3.0)
            elif dense_raw > 0:
                norm_score = min(1.0, dense_raw)
            else:
                norm_score = min(1.0, raw_score * 30.0)

        quality = max(lex_overlap, 0.55 * norm_score + 0.45 * lex_overlap)
        if quality > top_quality:
            top_quality = quality

    # Fewer than 2 items ALWAYS stays below 0.4 so 2nd-hop reformulation triggers
    if len(items) < 2:
        return round(min(0.38, 0.22 + 0.16 * top_quality), 4)

    count_factor = min(1.0, len(items) / 3.0)
    score = 0.48 * count_factor + 0.52 * top_quality
    return round(min(1.0, score), 4)


def _reformulate_query(
    ticker: str,
    aliases: list[str],
    pillar: str,
    sector_name: str,
    sector_keywords: list[str],
) -> str:
    """
    Build a broader 2nd-hop query using English + CJK company aliases from
    `company_names_for(ticker)` and pillar-specific financial synonyms.
    """
    parts: list[str] = []
    if ticker:
        parts.append(ticker)
    parts.extend(aliases[:4])
    if sector_name:
        parts.append(sector_name)
    parts.extend(sector_keywords[:4])
    parts.append(_PILLAR_SYNONYMS.get(pillar, "earnings guidance margin risk"))

    # Add CJK financial terms when ticker is HK/China or has CJK company aliases
    has_cjk = any(
        any("\u4e00" <= ch <= "\u9fff" for ch in alias)
        for alias in aliases
    ) or ticker.endswith((".HK", ".SS", ".SZ"))
    if has_cjk:
        parts.append(_CJK_FINANCIAL_SYNONYMS.get(pillar, ""))

    return _clean_query(" ".join(p for p in parts if p))


# ── Deduplication, Selection, & Normalization Helpers ──────────────

def _dedupe_key(item: dict[str, Any]) -> str:
    method = str(item.get("retrieval_method") or "")
    if method == "page_index":
        node_id = str(item.get("node_id") or "").strip()
        if node_id:
            return f"pi:{node_id}"
        return f"pi:{item.get('doc_id', '')}:{item.get('section_path', '')}:{item.get('page_number', '')}"
    if method in ("episodic_memory", "semantic_memory"):
        doc_id = str(item.get("doc_id") or item.get("memory_id") or item.get("fact_id") or "").strip()
        if doc_id:
            return f"mem:{doc_id}"
    c_url = canonical_url(str(item.get("url") or item.get("link") or item.get("source_url") or ""))
    if c_url:
        return f"url:{c_url}"
    c_title = canonical_title(str(item.get("title") or item.get("text") or ""))
    if c_title:
        return f"title:{c_title}"
    return f"id:{item.get('doc_id') or id(item)}"


def _dedupe_items(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    kept: list[dict[str, Any]] = []
    seen_keys: set[str] = set()
    seen_titles: set[str] = set()
    for item in items:
        key = _dedupe_key(item)
        method = str(item.get("retrieval_method") or "")
        c_title = (
            canonical_title(str(item.get("title") or ""))
            if method not in ("page_index", "episodic_memory", "semantic_memory")
            else ""
        )
        if key in seen_keys:
            continue
        if c_title and c_title in seen_titles:
            continue
        seen_keys.add(key)
        if c_title:
            seen_titles.add(c_title)
        kept.append(item)
    return kept


def _merge_pillar_items(
    hop1: list[dict[str, Any]],
    hop2: list[dict[str, Any]],
    *,
    limit: int,
) -> list[dict[str, Any]]:
    by_key: dict[str, dict[str, Any]] = {}
    for item in list(hop1) + list(hop2):
        key = _dedupe_key(item)
        existing = by_key.get(key)
        if existing is None or float(item.get("score") or 0.0) > float(existing.get("score") or 0.0):
            by_key[key] = dict(item)
    merged = sorted(by_key.values(), key=lambda it: float(it.get("score") or 0.0), reverse=True)
    return _dedupe_items(merged)[:limit]


def _select_and_deduplicate(
    pillars: list[EvidencePillarResult],
    *,
    max_items: int,
) -> list[dict[str, Any]]:
    """
    Round-robin balanced selection across all 4 pillars so every evidence dimension
    (news, SEC PageIndex, memory, supply-chain/risk) is represented before filling
    remaining slots up to `max_items`.
    """
    selected: list[dict[str, Any]] = []
    seen_keys: set[str] = set()
    seen_news_titles: set[str] = set()

    def _try_add(item: dict[str, Any]) -> bool:
        key = _dedupe_key(item)
        if key in seen_keys:
            return False
        method = str(item.get("retrieval_method") or "")
        c_title = (
            canonical_title(str(item.get("title") or ""))
            if method not in ("page_index", "episodic_memory", "semantic_memory")
            else ""
        )
        if c_title and c_title in seen_news_titles:
            return False
        seen_keys.add(key)
        if c_title:
            seen_news_titles.add(c_title)
        selected.append(item)
        return True

    # Round-robin across pillars layer-by-layer
    max_depth = max((len(p.items) for p in pillars), default=0)
    for depth in range(max_depth):
        for p in pillars:
            if len(selected) >= max_items:
                return selected
            if depth < len(p.items):
                _try_add(p.items[depth])

    return selected[:max_items]


def _finalize_evidence_item(item: dict[str, Any], *, cite_id: str) -> dict[str, Any]:
    """Ensure every item in `evidence_items` carries the complete provenance schema."""
    url = str(item.get("url") or item.get("link") or item.get("source_url") or "").strip()
    source = str(item.get("source") or "").strip()
    domain = str(item.get("domain") or "").strip() or _extract_domain(url, source)
    page_num = item.get("page_number")
    if page_num is not None:
        try:
            page_num = int(page_num)
        except (TypeError, ValueError):
            page_num = None

    return {
        "cite_id": cite_id,
        "source_type": str(item.get("source_type") or "news"),
        "title": str(item.get("title") or "").strip(),
        "url": url,
        "domain": domain,
        "section_path": str(item.get("section_path") or "").strip(),
        "page_number": page_num,
        "quote": str(item.get("quote") or "").strip(),
        "retrieval_method": str(item.get("retrieval_method") or "hybrid_rrf"),
        "published": str(item.get("published") or item.get("date") or "")[:20],
        "score": round(float(item.get("score") or 0.0), 4),
        # Helpful secondary provenance fields
        "ticker": str(item.get("ticker") or "").strip().upper(),
        "pillar": str(item.get("pillar") or ""),
        "source": source,
        "filing_type": str(item.get("filing_type") or ""),
        "agent_name": str(item.get("agent_name") or ""),
        "category": str(item.get("category") or ""),
    }


def _format_retrieval_badge(item: dict[str, Any]) -> str:
    method = str(item.get("retrieval_method") or "")
    if method == "page_index":
        sec_path = str(item.get("section_path") or "")
        short_sec = _short_section_label(sec_path)
        page_num = item.get("page_number")
        parts = ["PageIndex"]
        if short_sec:
            parts.append(short_sec)
        if page_num is not None:
            parts.append(f"p.{page_num}")
        return " · ".join(parts)

    if method == "episodic_memory":
        agent = str(item.get("agent_name") or "").strip()
        return f"Episodic Memory · {agent}" if agent else "Episodic Memory"

    if method == "semantic_memory":
        cat = str(item.get("category") or "").strip()
        return f"Semantic Memory · {cat}" if cat else "Semantic Memory"

    label = "Hybrid RRF" if method == "hybrid_rrf" else ("Dense Vector" if method == "dense" else "BM25+")
    origin = str(item.get("source") or item.get("domain") or "").strip()
    return f"{label} · {origin}" if origin else label


def _short_section_label(section_path: str) -> str:
    if not section_path:
        return ""
    first = section_path.split(">", 1)[0].strip()
    m = re.match(r"(?i)^(Item\s+\d+[A-Z]?(?:\.\d+)?)", first)
    if m:
        return m.group(1)
    return first[:28]


def _normalize_article(article: Any, idx: int) -> dict[str, Any]:
    if isinstance(article, dict):
        d = dict(article)
    else:
        d = {
            "title": getattr(article, "title", ""),
            "source": getattr(article, "source", ""),
            "link": getattr(article, "link", ""),
            "url": getattr(article, "link", "") or getattr(article, "url", ""),
            "published": getattr(article, "published", ""),
            "raw_summary": getattr(article, "raw_summary", ""),
            "condensed_summary": getattr(article, "condensed_summary", ""),
            "relevance_tag": getattr(article, "relevance_tag", ""),
            "ticker": getattr(article, "ticker", ""),
        }
    url = str(d.get("url") or d.get("link") or "").strip()
    d["url"] = url
    d.setdefault("link", url)
    d.setdefault("domain", _extract_domain(url, str(d.get("source") or "")))
    d.setdefault("source_type", "news")
    if not d.get("text"):
        d["text"] = str(
            d.get("condensed_summary") or d.get("raw_summary") or d.get("summary") or ""
        )
    d.setdefault("doc_id", f"news_{idx}")
    return d


def _normalize_dense_hit(hit: dict[str, Any], idx: int) -> dict[str, Any]:
    d = dict(hit or {})
    url = str(d.get("url") or d.get("link") or d.get("source_url") or "").strip()
    d["url"] = url
    d.setdefault("link", url)
    d.setdefault("domain", _extract_domain(url, str(d.get("source") or "")))
    d.setdefault("source_type", "news")
    d.setdefault("retrieval_method", "dense")
    d.setdefault("doc_id", f"dense_{idx}")
    return d


def _extract_domain(url: str, fallback: str = "") -> str:
    if url:
        try:
            host = urlsplit(url).netloc.lower()
            if host.startswith("www."):
                host = host[4:]
            if host:
                return host
        except ValueError:
            pass
    return str(fallback or "").strip()


def _extract_news_quote(text: str, query: str, *, target_chars: int = 220) -> str:
    cleaned = re.sub(r"\s+", " ", str(text or "")).strip()
    if not cleaned:
        return ""
    if len(cleaned) <= target_chars:
        return cleaned

    q_set = set(tokenize_hybrid(query))
    sentences = [s.strip() for s in _SENTENCE_SPLIT_RE.split(cleaned) if s.strip()]
    best = sentences[0]
    best_hits = -1
    for sent in sentences:
        hits = len(q_set & set(tokenize_hybrid(sent)))
        if hits > best_hits:
            best_hits = hits
            best = sent

    if len(best) <= target_chars:
        return best
    cut = best.rfind(" ", 0, target_chars - 3)
    return (best[:cut] if cut > target_chars // 2 else best[: target_chars - 3]).rstrip() + "..."


def _get_company_names(ticker: str) -> list[str]:
    """Resolve English & CJK company aliases lazily via `utils.numerical_validator`."""
    t_upper = str(ticker or "").strip().upper()
    if not t_upper:
        return []
    try:
        from utils.numerical_validator import company_names_for
        names = company_names_for(t_upper)
        if names:
            return list(names)
    except Exception:
        pass
    return list(_FALLBACK_COMPANY_NAMES.get(t_upper, []))


def _tree_mentions_entity(tree: PageIndexTree, ticker: str, aliases: list[str]) -> bool:
    if not ticker:
        return True
    for page in tree.all_pages():
        blob = f"{page.section_path} {page.text}"
        if re.search(rf"(?<![A-Za-z0-9]){re.escape(ticker)}(?![A-Za-z0-9])", blob, re.IGNORECASE):
            return True
        blob_lower = blob.lower()
        for alias in aliases:
            if not alias:
                continue
            if any(ord(ch) > 127 for ch in alias):
                if alias in blob:
                    return True
            elif re.search(rf"(?<![A-Za-z0-9]){re.escape(alias.lower())}(?![A-Za-z0-9])", blob_lower):
                return True
    return False


def _item_matches_ticker(item: dict[str, Any], ticker: str, aliases: list[str]) -> bool:
    it_ticker = str(item.get("ticker") or "").strip().upper()
    if it_ticker:
        return it_ticker == ticker
    blob = f"{item.get('title') or ''} {item.get('quote') or ''} {item.get('section_path') or ''}"
    if re.search(rf"(?<![A-Za-z0-9]){re.escape(ticker)}(?![A-Za-z0-9])", blob, re.IGNORECASE):
        return True
    blob_lower = blob.lower()
    for alias in aliases:
        if any(ord(ch) > 127 for ch in alias):
            if alias in blob:
                return True
        elif alias and re.search(rf"(?<![A-Za-z0-9]){re.escape(alias.lower())}(?![A-Za-z0-9])", blob_lower):
            return True
    return False


def _clean_query(raw: str) -> str:
    return " ".join(str(raw or "").split())


__all__ = [
    "COVERAGE_THRESHOLD",
    "EvidencePillarResult",
    "AgenticEvidenceBundle",
    "run_agentic_rag",
    "format_agentic_evidence_for_prompt",
]
