"""
ChromaDB Vector Store — persistent memory for the analysis pipeline.

WHY THIS EXISTS:
Without a vector store, every pipeline run starts from scratch. The LLM
has no memory of what it analyzed last week. This means:
- It can't say "margins have been declining for 3 consecutive quarters"
- It can't compare current news sentiment to last week's
- It can't track evolving narratives over time

ChromaDB gives us a local, embedded vector database. Every time the pipeline
runs, it stores:
1. News articles (title + summary, with source/date metadata)
2. SEC filing sections (MD&A, Risk Factors — the real text)
3. Analysis reports (the LLM's own previous conclusions)

Before the next analysis, we query this store for relevant historical context.
The LLM then sees both CURRENT data AND HISTORICAL context, enabling it
to reason about trends, not just snapshots.

ARCHITECTURE:
- ChromaDB PersistentClient stores data in ./chroma_db/ directory
- Default embedding: ChromaDB's built-in ONNX MiniLM model (no GPU needed)
- Three collections: news, filings, analyses
- Each document tagged with sector_id, run_id, date for filtering
- Graceful degradation: if chromadb isn't installed, pipeline runs fine without RAG
"""

from __future__ import annotations

import logging
import os
import re
import threading
import time
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from typing import TYPE_CHECKING

logger = logging.getLogger(__name__)

if TYPE_CHECKING:
    from models.state import PipelineState, Article

# ── Graceful import ──────────────────────────────────────────────
# ChromaDB is optional. If not installed, all functions return empty
# results and the pipeline continues without RAG context.
try:
    import chromadb
    CHROMADB_AVAILABLE = True
except ImportError:
    CHROMADB_AVAILABLE = False

# ── Paths & Constants ────────────────────────────────────────────
# CHROMA_DB_PATH can be overridden via env var to point to a persistent
# volume outside the project directory (survives git pulls/deployments).
# Example .env entry:  CHROMA_DB_PATH=/data/chroma_db
_default_chroma_path = os.path.join(
    os.path.dirname(os.path.dirname(__file__)), "chroma_db"
)
CHROMA_DB_PATH = os.environ.get("CHROMA_DB_PATH", _default_chroma_path)

# Collection names
COL_NEWS = "news_articles"
COL_FILINGS = "sec_filings"
COL_ANALYSES = "analysis_reports"

# How many results to return from each collection when querying
DEFAULT_N_RESULTS = 5

# Maximum document length (chars) to store per embedding
MAX_DOC_LENGTH = 2000


# ═══════════════════════════════════════════════════════════════════
# CLIENT MANAGEMENT
# ═══════════════════════════════════════════════════════════════════

_client = None
_client_lock = threading.Lock()  # Prevents concurrent ONNX model init race


def _get_client():
    """Lazy-init ChromaDB PersistentClient. Cached for the session."""
    global _client
    if _client is None:
        with _client_lock:
            if _client is None:  # double-checked locking
                if not CHROMADB_AVAILABLE:
                    return None
                _client = chromadb.PersistentClient(path=CHROMA_DB_PATH)
    return _client


def _get_collection(name: str):
    """Get or create a collection. Returns None if ChromaDB unavailable."""
    client = _get_client()
    if client is None:
        return None
    return client.get_or_create_collection(
        name=name,
        metadata={"hnsw:space": "cosine"},  # Cosine similarity for text
    )


def warm_up() -> bool:
    """
    Pre-initialise the ChromaDB client and all collections in a single thread
    BEFORE parallel sector workers start.  This ensures the ONNX embedding
    model is downloaded and cached exactly once, avoiding a race condition
    where concurrent threads corrupt the model.onnx protobuf file on first run.

    Returns True if ChromaDB is available, False otherwise.
    """
    if not CHROMADB_AVAILABLE:
        return False
    try:
        for col in (COL_NEWS, COL_FILINGS, COL_ANALYSES):
            _get_collection(col)
        logger.debug("ChromaDB warm-up complete")
        return True
    except Exception as exc:  # noqa: BLE001
        logger.warning("ChromaDB warm-up failed (RAG will be skipped): %s", exc)
        return False


def is_available() -> bool:
    """Check if ChromaDB is installed and functional."""
    return CHROMADB_AVAILABLE


# ═══════════════════════════════════════════════════════════════════
# INGEST: Store documents in the vector DB
# ═══════════════════════════════════════════════════════════════════

_ISO_DATE_PREFIX_RE = re.compile(r"^\d{4}-\d{2}-\d{2}")


def _parse_published_ts(raw: object) -> int | None:
    """Parse an article's published timestamp to UTC Unix epoch seconds, or None."""
    if isinstance(raw, datetime):
        dt_utc = (
            raw.replace(tzinfo=timezone.utc)
            if raw.tzinfo is None
            else raw.astimezone(timezone.utc)
        )
        return int(dt_utc.timestamp())
    if isinstance(raw, date):
        return int(datetime(raw.year, raw.month, raw.day, tzinfo=timezone.utc).timestamp())
    if not isinstance(raw, str):
        return None
    text = raw.strip()
    if not text or text.lower() == "unknown":
        return None
    # Full ISO-8601 datetime or date
    iso_candidate = text[:-1] + "+00:00" if text.endswith("Z") else text
    try:
        if len(text) == 10 and _ISO_DATE_PREFIX_RE.match(text):
            d = date.fromisoformat(text)
            return int(datetime(d.year, d.month, d.day, tzinfo=timezone.utc).timestamp())
        dt = datetime.fromisoformat(iso_candidate)
        dt_utc = (
            dt.replace(tzinfo=timezone.utc)
            if dt.tzinfo is None
            else dt.astimezone(timezone.utc)
        )
        return int(dt_utc.timestamp())
    except ValueError:
        pass
    # RFC-2822 RSS dates (e.g. "Thu, 11 Jun 2026 14:00:00 GMT")
    try:
        dt = parsedate_to_datetime(text)
        if dt is not None:
            dt_utc = (
                dt.replace(tzinfo=timezone.utc)
                if dt.tzinfo is None
                else dt.astimezone(timezone.utc)
            )
            return int(dt_utc.timestamp())
    except Exception:
        pass
    # Fallback: ISO date prefix
    if len(text) >= 10 and _ISO_DATE_PREFIX_RE.match(text):
        try:
            d = date.fromisoformat(text[:10])
            return int(datetime(d.year, d.month, d.day, tzinfo=timezone.utc).timestamp())
        except ValueError:
            return None
    return None


def ingest_articles(
    articles: list,
    sector_id: str,
    run_id: str,
) -> int:
    """
    Store news articles in the vector DB.

    Each article becomes a document: "TITLE\nSUMMARY"
    Metadata: source, published date, sector, run_id, link

    Returns number of documents ingested.
    """
    collection = _get_collection(COL_NEWS)
    if collection is None:
        return 0

    docs = []
    metadatas = []
    ids = []

    for i, article in enumerate(articles):
        # Build document text — articles may be Article dataclass or plain dict
        if hasattr(article, "__dataclass_fields__"):
            # Dataclass Article object
            title = getattr(article, "title", "")
            summary = getattr(article, "raw_summary", "") or getattr(article, "condensed_summary", "")
            source = getattr(article, "source", "")
            published = getattr(article, "published", "")
            link = getattr(article, "link", "")
        else:
            # Plain dict
            title = article.get("title", "")
            summary = article.get("raw_summary", "") or article.get("summary", "")
            source = article.get("source", "")
            published = article.get("published", "")
            link = article.get("link", "")

        doc = f"{title}\n{summary}"[:MAX_DOC_LENGTH]

        if len(doc.strip()) < 20:
            continue  # Skip empty articles

        tag = ""
        if hasattr(article, "relevance_tag"):
            tag = getattr(article, "relevance_tag", "") or ""
        elif isinstance(article, dict):
            tag = article.get("relevance") or article.get("relevance_tag") or ""
        ticker_match = re.search(r"ticker(?:-search)?:([A-Za-z0-9.\-]+)", str(tag))
        ticker = ticker_match.group(1).upper() if ticker_match else ""
        pub_clean = str(published or "").strip()
        pub_ts = _parse_published_ts(pub_clean)
        meta = {
            "source": source[:100],
            "published": pub_clean[:32],
            "sector_id": sector_id,
            "run_id": run_id,
            "link": link[:500],
            "title": (title or "")[:180],
            "ticker": ticker,
            "ingested_at": datetime.now(timezone.utc).isoformat()[:19],
            "doc_type": "news",
        }
        if pub_ts is not None:
            meta["published_ts"] = pub_ts

        doc_id = f"{run_id}_{sector_id}_news_{i}"
        docs.append(doc)
        metadatas.append(meta)
        ids.append(doc_id)

    if docs:
        # ChromaDB upsert handles duplicates gracefully
        collection.upsert(documents=docs, metadatas=metadatas, ids=ids)

    return len(docs)


def ingest_filings(
    filings: list[dict],
    sector_id: str,
    run_id: str,
) -> int:
    """
    Store SEC filing text sections in the vector DB.

    Each filing section (MD&A, Risk Factors, etc.) becomes its own
    document for more precise retrieval.

    Returns number of documents ingested.
    """
    collection = _get_collection(COL_FILINGS)
    if collection is None:
        return 0

    docs = []
    metadatas = []
    ids = []

    for fi, filing in enumerate(filings):
        if "error" in filing:
            continue

        ticker = filing.get("ticker", "")
        ftype = filing.get("type", "")
        date = filing.get("date", "")

        for j, section in enumerate(filing.get("text_sections", [])):
            doc = (
                f"{ticker} {ftype} ({date}) — {section['name']}\n\n"
                f"{section['text']}"
            )[:MAX_DOC_LENGTH]

            if len(doc.strip()) < 50:
                continue

            meta = {
                "ticker": ticker,
                "filing_type": ftype,
                "date": date,
                "section_tag": section.get("tag", ""),
                "section_name": section.get("name", ""),
                "sector_id": sector_id,
                "run_id": run_id,
                "ingested_at": datetime.now(timezone.utc).isoformat()[:19],
                "doc_type": "filing",
            }

            # Include filing index (fi) to avoid duplicate IDs when same ticker
            # has multiple filings (e.g. 10-K + 10-Q) with same section tags
            doc_id = f"{run_id}_{sector_id}_filing_{ticker}_{fi}_{section.get('tag', j)}"
            docs.append(doc)
            metadatas.append(meta)
            ids.append(doc_id)

    if docs:
        collection.upsert(documents=docs, metadatas=metadatas, ids=ids)

    return len(docs)


def ingest_analysis(
    analysis_text: str,
    sector_id: str,
    sector_name: str,
    run_id: str,
    confidence_score: float = 0.0,
) -> int:
    """
    Store a completed analysis report in the vector DB.

    This enables the LLM to reference its OWN previous conclusions:
    "Last week I noted that NVDA margins were under pressure..."

    Returns number of documents ingested.
    """
    collection = _get_collection(COL_ANALYSES)
    if collection is None:
        return 0

    if not analysis_text or len(analysis_text.strip()) < 100:
        return 0

    # Split long analysis into chunks for better retrieval
    chunks = _split_into_chunks(analysis_text, chunk_size=MAX_DOC_LENGTH, overlap=200)

    docs = []
    metadatas = []
    ids = []

    for i, chunk in enumerate(chunks):
        meta = {
            "sector_id": sector_id,
            "sector_name": sector_name,
            "run_id": run_id,
            "confidence_score": str(confidence_score),
            "chunk_index": str(i),
            "total_chunks": str(len(chunks)),
            "ingested_at": datetime.now(timezone.utc).isoformat()[:19],
            "doc_type": "analysis",
        }

        doc_id = f"{run_id}_{sector_id}_analysis_{i}"
        docs.append(chunk)
        metadatas.append(meta)
        ids.append(doc_id)

    if docs:
        collection.upsert(documents=docs, metadatas=metadatas, ids=ids)

    return len(docs)


# ═══════════════════════════════════════════════════════════════════
# QUERY: Retrieve relevant historical context
# ═══════════════════════════════════════════════════════════════════

def _ingested_within_hours(meta: dict, hours: float) -> bool:
    raw = str((meta or {}).get("ingested_at") or "")
    if not raw:
        return False
    try:
        stamp = datetime.fromisoformat(raw)
    except ValueError:
        return False
    if stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - stamp).total_seconds() < hours * 3600


def query_relevant_context(
    sector_id: str,
    query_texts: list[str],
    exclude_run_id: str | None = None,
    n_results: int = DEFAULT_N_RESULTS,
    tickers: list[str] | None = None,
) -> dict:
    """
    Query all collections for context relevant to the current analysis.

    Args:
        sector_id: Filter to this sector's data
        query_texts: Search queries (e.g., sector name, ticker names, key themes)
        exclude_run_id: Skip documents from the current run (avoid self-reference)
        n_results: Max results per collection per query

    Returns:
        Dict with:
        - news: list of {text, source, published, score}
        - filings: list of {text, ticker, type, date, section, score}
        - analyses: list of {text, run_id, confidence, score}
        - total_results: int
        - query_time_seconds: float
    """
    if not CHROMADB_AVAILABLE:
        return _empty_context()

    start = time.time()
    result = {
        "news": [],
        "filings": [],
        "analyses": [],
        "total_results": 0,
        "query_time_seconds": 0.0,
    }

    # Query by ticker. A named sector is used only when no ticker was given.
    # "general" is not a sector filter — it used to mix other companies in.
    where_filter = retrieval_where(sector_id, tickers)
    wanted = [str(t).upper() for t in (tickers or []) if t]

    # Query each collection
    for col_name, result_key, meta_extractor in [
        (COL_NEWS, "news", _extract_news_meta),
        (COL_FILINGS, "filings", _extract_filing_meta),
        (COL_ANALYSES, "analyses", _extract_analysis_meta),
    ]:
        try:
            collection = _get_collection(col_name)
            if collection is None or collection.count() == 0:
                continue

            ask = min(max(n_results * 4, n_results), collection.count())
            query_kwargs = {
                "query_texts": query_texts,
                "n_results": ask,
            }
            if where_filter:
                query_kwargs["where"] = where_filter
            query_result = collection.query(**query_kwargs)

            # Flatten results across query texts
            seen_ids = set()
            for batch_idx in range(len(query_result.get("ids", []))):
                batch_ids = query_result["ids"][batch_idx]
                batch_docs = query_result["documents"][batch_idx]
                batch_metas = query_result["metadatas"][batch_idx]
                batch_distances = query_result.get("distances", [[]])[batch_idx]

                for j, doc_id in enumerate(batch_ids):
                    # Skip current run's own documents
                    meta = batch_metas[j] if j < len(batch_metas) else {}
                    if exclude_run_id and meta.get("run_id") == exclude_run_id:
                        continue
                    # Same-board analysts should not see each other's write-ups
                    # from the last 12 hours. Older notes stay available.
                    if result_key == "analyses" and _ingested_within_hours(meta, 12):
                        continue

                    # Deduplicate across queries
                    if doc_id in seen_ids:
                        continue
                    seen_ids.add(doc_id)

                    doc_text = batch_docs[j] if j < len(batch_docs) else ""
                    distance = batch_distances[j] if j < len(batch_distances) else 1.0
                    # ChromaDB cosine distance: 0 = identical, 2 = opposite
                    # Convert to similarity score: 1 - (distance/2)
                    similarity = round(1.0 - (distance / 2.0), 3)

                    entry = meta_extractor(doc_text, meta, similarity)
                    result[result_key].append(entry)

        except Exception as e:
            # Don't let a ChromaDB error crash the pipeline
            logger.warning("ChromaDB query error on %s: %s", col_name, e)
            continue

    # Sort each result list by similarity (best first), then drop other
    # companies, weak matches and duplicate headlines.
    dropped = 0
    for key in ["news", "filings", "analyses"]:
        kept, dups = filter_retrieved_hits(result[key], tickers=wanted, kind=key)
        result[key] = kept
        dropped += dups

    news = result["news"]
    if news and wanted:
        same = sum(1 for hit in news if str(hit.get("ticker") or "").upper() in set(wanted))
        result["same_ticker_share"] = round(same / len(news), 3)
    else:
        result["same_ticker_share"] = None
    result["duplicates_dropped"] = dropped
    result["scores"] = [hit.get("score") for hit in news]
    result["total_results"] = sum(len(result[k]) for k in ["news", "filings", "analyses"])
    result["query_time_seconds"] = round(time.time() - start, 2)

    return result


def format_rag_context(context: dict, max_chars: int = 4000) -> str:
    """
    Format RAG query results into a text block for the LLM prompt.

    Returns empty string if no relevant context found.
    """
    if not context or context.get("total_results", 0) == 0:
        return ""

    lines = [
        "## HISTORICAL CONTEXT (from previous analyses)\n",
        "The following context was retrieved from your previous analysis runs. ",
        "Use it to identify TRENDS and CHANGES over time — not just this week's snapshot.\n",
    ]
    chars_used = sum(len(l) for l in lines)

    # Previous analyses (most valuable — the LLM's own prior reasoning)
    analyses = context.get("analyses", [])
    if analyses:
        lines.append("\n### Previous Analysis Insights")
        for a in analyses[:2]:  # At most two past analyses
            chunk = a.get("text", "")[:800]
            if chars_used + len(chunk) > max_chars:
                break
            score = a.get("score", 0)
            lines.append(f"\n*[Relevance: {score:.0%} | Run: {a.get('run_id', '?')}]*")
            lines.append(chunk)
            chars_used += len(chunk) + 80

    # Previous filings context
    filings = context.get("filings", [])
    if filings and chars_used < max_chars - 500:
        lines.append("\n### Historical Filing Excerpts")
        for f in filings[:2]:
            chunk = f.get("text", "")[:600]
            if chars_used + len(chunk) > max_chars:
                break
            ticker = f.get("ticker", "?")
            ftype = f.get("type", "?")
            date = f.get("date", "?")
            lines.append(f"\n*[{ticker} {ftype} ({date}) — relevance: {f.get('score', 0):.0%}]*")
            lines.append(chunk)
            chars_used += len(chunk) + 80

    # Previous news (least priority — current news is already in the prompt)
    news = context.get("news", [])
    if news and chars_used < max_chars - 300:
        lines.append("\n### Related Past News")
        for n in news[:3]:
            text = n.get("text", "")[:300]
            if chars_used + len(text) > max_chars:
                break
            source = n.get("source", "?")
            published = n.get("published", "?")[:10]
            lines.append(f"- [{source}, {published}] {text}")
            chars_used += len(text) + 50

    # Only return if we actually got meaningful content
    if chars_used < 200:
        return ""

    lines.append(f"\n*({context['total_results']} total results retrieved in "
                 f"{context['query_time_seconds']:.1f}s)*")

    return "\n".join(lines)


# ═══════════════════════════════════════════════════════════════════
# STATS & MANAGEMENT
# ═══════════════════════════════════════════════════════════════════

def get_store_stats() -> dict:
    """Get statistics about what's stored in the vector DB."""
    if not CHROMADB_AVAILABLE:
        return {"available": False, "reason": "chromadb not installed"}

    client = _get_client()
    if client is None:
        return {"available": False, "reason": "client init failed"}

    stats = {"available": True, "collections": {}}
    for col_name in [COL_NEWS, COL_FILINGS, COL_ANALYSES]:
        try:
            col = client.get_or_create_collection(name=col_name)
            stats["collections"][col_name] = {
                "count": col.count(),
            }
        except Exception as e:
            stats["collections"][col_name] = {"error": str(e)}

    stats["total_documents"] = sum(
        c.get("count", 0) for c in stats["collections"].values()
        if isinstance(c, dict) and "count" in c
    )
    stats["db_path"] = CHROMA_DB_PATH

    return stats


def clear_collection(collection_name: str) -> bool:
    """Delete all documents in a collection. Use carefully!"""
    client = _get_client()
    if client is None:
        return False
    try:
        collection = client.get_or_create_collection(name=collection_name)
        if collection.count() > 0:
            all_ids = collection.get()["ids"]
            if all_ids:
                collection.delete(ids=all_ids)
        return True
    except Exception:
        return False


# ═══════════════════════════════════════════════════════════════════
# INTERNAL HELPERS
# ═══════════════════════════════════════════════════════════════════

def _empty_context() -> dict:
    return {
        "news": [],
        "filings": [],
        "analyses": [],
        "total_results": 0,
        "query_time_seconds": 0.0,
    }


def _extract_news_meta(text: str, meta: dict, score: float) -> dict:
    title = meta.get("title") or (text.split("\n", 1)[0] if text else "")
    return {
        "text": text,
        "title": title,
        "source": meta.get("source", ""),
        "published": meta.get("published", ""),
        "link": meta.get("link", ""),
        "ticker": meta.get("ticker", ""),
        "score": score,
    }


def _extract_filing_meta(text: str, meta: dict, score: float) -> dict:
    return {
        "text": text,
        "ticker": meta.get("ticker", ""),
        "type": meta.get("filing_type", ""),
        "date": meta.get("date", ""),
        "section": meta.get("section_name", ""),
        "score": score,
    }


def _extract_analysis_meta(text: str, meta: dict, score: float) -> dict:
    return {
        "text": text,
        "title": (text or "").split("\n", 1)[0][:180],
        "run_id": meta.get("run_id", ""),
        "ticker": meta.get("ticker", ""),
        "link": meta.get("link", ""),
        "confidence": meta.get("confidence_score", ""),
        "score": score,
    }


_GENERAL_SECTORS = {"", "general", "unknown", "uncategorized"}
SIMILARITY_FLOOR = 0.45
MAX_STORED_ANALYSES = 2


def retrieval_where(sector_id: str, tickers: list[str] | None) -> dict | None:
    """Ticker filter first. Sector filter only for a named sector with no ticker."""
    clean = [str(t).upper() for t in (tickers or []) if t]
    if clean:
        if len(clean) == 1:
            return {"ticker": clean[0]}
        return {"ticker": {"$in": clean}}
    if (sector_id or "").strip().lower() in _GENERAL_SECTORS:
        return None
    return {"sector_id": sector_id}


def _canonical_link(url: str) -> str:
    """Normalize article URLs by stripping tracking query parameters and fragments."""
    raw = str(url or "").strip()
    if not raw:
        return ""
    from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

    parts = urlsplit(raw)
    if not parts.scheme or not parts.netloc:
        return raw.lower()
    kept_q = sorted(
        (k, v)
        for k, v in parse_qsl(parts.query, keep_blank_values=True)
        if not k.lower().startswith(("utm_", "at_"))
        and k.lower() not in {"fbclid", "gclid", "oc", "cmpid", "mc_cid", "mc_eid"}
    )
    path = parts.path.rstrip("/") or "/"
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), path, urlencode(kept_q), ""))


def _canonical_title(text: str) -> str:
    """Normalize headline text by stripping trailing publisher suffixes and punctuation."""
    raw = str(text or "").split("\n", 1)[0].strip().lower()
    if not raw:
        return ""
    # Strip syndicated publisher suffixes like " - Reuters" or " | CNBC"
    raw = re.sub(r"\s+[-|—]\s+[^-|—]{2,45}$", "", raw)
    raw = re.sub(r"[^\w\u4e00-\u9fff]+", " ", raw)
    return " ".join(raw.split())[:180]


def filter_retrieved_hits(
    hits: list[dict],
    *,
    tickers: list[str] | None,
    kind: str = "news",
    floor: float = SIMILARITY_FLOOR,
    max_analyses: int = MAX_STORED_ANALYSES,
) -> tuple[list[dict], int]:
    """Keep the right ticker, drop weak scores and duplicate link or title.

    Returns (kept, duplicates_dropped).
    """
    wanted = {str(t).upper() for t in (tickers or []) if t}
    ordered = sorted(hits or [], key=lambda hit: float(hit.get("score") or 0), reverse=True)
    kept: list[dict] = []
    seen_links: set[str] = set()
    seen_titles: set[str] = set()
    dropped = 0
    analyses = 0
    for hit in ordered:
        score = float(hit.get("score") or 0)
        if score < floor:
            continue
        ticker = str(hit.get("ticker") or "").upper()
        if wanted and ticker not in wanted:
            continue
        if kind == "analyses" and analyses >= max_analyses:
            continue
        link = _canonical_link(hit.get("link") or "")
        title = _canonical_title(hit.get("title") or hit.get("text") or "")
        if link and link in seen_links:
            dropped += 1
            continue
        if title and title in seen_titles:
            dropped += 1
            continue
        if link:
            seen_links.add(link)
        if title:
            seen_titles.add(title)
        if kind == "analyses":
            analyses += 1
        kept.append(hit)
    return kept, dropped


def _tickers_mentioned(text: str) -> set[str]:
    from utils.numerical_validator import _TICKER_COMPANY_NAMES

    found: set[str] = set()
    blob = text or ""
    upper = blob.upper()
    for ticker, names in _TICKER_COMPANY_NAMES.items():
        if re.search(rf"\b{re.escape(ticker)}\b", blob):
            found.add(ticker)
        for name in names:
            is_cjk = bool(re.search(r"[\u4e00-\u9fff]", name))
            if (is_cjk and len(name) >= 2 and name in blob) or (len(name) >= 4 and name.upper() in upper):
                found.add(ticker)
    return found


def retag_general_news(path: str | None = None) -> int:
    """Stamp a ticker on news chunks stored under sector 'general'.

    A chunk is updated only when the title, or else the document, names
    exactly one known company. The store is not deleted.
    """
    if not CHROMADB_AVAILABLE:
        return 0
    client = None
    if path:
        import chromadb

        client = chromadb.PersistentClient(path=path)
        try:
            collection = client.get_collection(COL_NEWS)
        except Exception:
            return 0
    else:
        collection = _get_collection(COL_NEWS)
    if collection is None:
        return 0
    try:
        data = collection.get(where={"sector_id": "general"}, include=["documents", "metadatas"])
    except Exception:
        logger.warning("Could not read general news chunks for retag", exc_info=True)
        return 0
    ids = data.get("ids") or []
    docs = data.get("documents") or []
    metas = data.get("metadatas") or []
    updated = 0
    new_ids = []
    new_metas = []
    for doc_id, doc, meta in zip(ids, docs, metas):
        meta = dict(meta or {})
        if meta.get("ticker"):
            continue
        title = str(meta.get("title") or (doc or "").split("\n", 1)[0])
        found = _tickers_mentioned(title)
        if len(found) != 1:
            found = _tickers_mentioned(doc or "")
        if len(found) != 1:
            continue
        meta["ticker"] = next(iter(found))
        new_ids.append(doc_id)
        new_metas.append(meta)
        updated += 1
    if new_ids:
        collection.update(ids=new_ids, metadatas=new_metas)
    return updated


def _split_into_chunks(
    text: str,
    chunk_size: int = 2000,
    overlap: int = 200,
) -> list[str]:
    """
    Split text into overlapping chunks for embedding.

    Uses sentence-boundary splitting where possible.
    """
    if len(text) <= chunk_size:
        return [text]

    chunks = []
    start = 0

    while start < len(text):
        end = start + chunk_size

        # Try to end at a sentence boundary
        if end < len(text):
            # Look for ". " within the last 200 chars of the chunk
            boundary = text.rfind(". ", max(start, end - 200), end)
            if boundary > start:
                end = boundary + 1  # Include the period

        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)

        # Move start forward, with overlap for context continuity
        start = end - overlap if end < len(text) else len(text)

    return chunks
