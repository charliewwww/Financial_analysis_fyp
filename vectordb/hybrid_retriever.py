"""
Hybrid Retriever — BM25+ with CJK bigrams + Dense Vector + Reciprocal Rank Fusion
+ Zero-Lookahead Temporal Filtering.

Pure Python 3.12 stdlib only (zero mandatory pip dependencies, 100% offline).
Designed to retrieve accurately across both US equities (dotted tickers like `brk.b`,
hyphenated codes like `10-q`, `50-day`, `dgs10`) and Hong Kong / Chinese markets
(`0700.hk`, overlapping CJK bigrams).
"""

from __future__ import annotations

import hashlib
import math
import re
from collections import Counter
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


# ── Constants & Tokenization ───────────────────────────────────────

_ASCII_TOKEN_RE = re.compile(r"[a-z0-9]+(?:[._-][a-z0-9]+)*")
_CJK_SEQ_RE = re.compile(r"[\u4e00-\u9fff]+")

# Ultra-common English function words downweighted inside BM25 scoring when
# informative query tokens exist (kept intact by `tokenize_hybrid`).
_BM25_STOPWORDS: frozenset[str] = frozenset({
    "a", "an", "and", "are", "as", "at", "be", "been", "by", "for", "from",
    "in", "is", "it", "of", "on", "or", "that", "the", "this", "to", "was",
    "were", "with",
})

# Lightweight built-in alias fallback for ticker filtering when untagged articles
# are searched offline without importing `utils.numerical_validator`.
_FALLBACK_TICKER_ALIASES: dict[str, tuple[str, ...]] = {
    "NVDA": ("nvidia",),
    "TSM": ("tsmc", "taiwan semiconductor"),
    "AMD": ("advanced micro",),
    "INTC": ("intel",),
    "AVGO": ("broadcom",),
    "ASML": ("asml",),
    "MSFT": ("microsoft",),
    "GOOGL": ("google", "alphabet"),
    "META": ("meta platforms", "facebook"),
    "AMZN": ("amazon",),
    "AAPL": ("apple",),
    "TSLA": ("tesla",),
    "0700.HK": ("tencent", "騰訊", "腾讯"),
    "9988.HK": ("alibaba", "阿里巴巴"),
    "1299.HK": ("aia", "友邦"),
    "0005.HK": ("hsbc", "滙豐", "汇丰"),
    "3690.HK": ("meituan", "美團", "美团"),
    "1810.HK": ("xiaomi", "小米"),
    "0388.HK": ("hkex", "港交所"),
    "1211.HK": ("byd", "比亞迪", "比亚迪"),
    "0941.HK": ("china mobile", "中國移動", "中移動"),
    "0981.HK": ("smic", "中芯國際", "中芯国际"),
    "9618.HK": ("jd.com", "京東", "京东"),
    "9888.HK": ("baidu", "百度"),
}


def tokenize_hybrid(text: str) -> list[str]:
    """
    Hybrid financial tokenizer supporting ASCII tickers/codes and CJK bigrams.

    - Lowercases ASCII alphanumeric tokens while preserving dotted tickers
      (`0700.hk`, `brk.b`), hyphenated terms (`10-q`, `50-day`), and codes (`dgs10`).
    - Extracts overlapping CJK character bigrams (`[\\u4e00-\\u9fff]`) so Hong Kong
      and Chinese news/filings retrieve accurately without external segmenters.
    """
    if not text:
        return []

    tokens: list[str] = []
    lower = str(text).lower()

    for m in _ASCII_TOKEN_RE.finditer(lower):
        tok = m.group(0)
        if tok:
            tokens.append(tok)

    for m in _CJK_SEQ_RE.finditer(str(text)):
        seq = m.group(0)
        if len(seq) == 1:
            tokens.append(seq)
        else:
            for i in range(len(seq) - 1):
                tokens.append(seq[i : i + 2])

    return tokens


# ── Date Parsing & Temporal Isolation ──────────────────────────────

def parse_date(value: Any) -> date | None:
    """
    Parse ISO-8601, YYYY-MM-DD, YYYY/MM/DD, or RFC-2822 RSS timestamps into a `date`.
    Returns `None` when empty or unparseable.
    """
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value

    raw = str(value).strip()
    if not raw or raw.lower() in {"unknown", "none", "null", "n/a"}:
        return None

    # Fast path for YYYY-MM-DD prefix (covers ISO timestamps & plain dates)
    iso_m = re.match(r"^(\d{4})[-/](\d{2})[-/](\d{2})", raw)
    if iso_m:
        try:
            return date(int(iso_m.group(1)), int(iso_m.group(2)), int(iso_m.group(3)))
        except ValueError:
            pass

    # Standard fromisoformat (supports trailing Z in Python 3.11+)
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        return dt.date()
    except ValueError:
        pass

    # RFC 2822 RSS date (e.g. "Mon, 14 Apr 2025 12:30:00 GMT")
    try:
        dt = parsedate_to_datetime(raw)
        if dt is not None:
            return dt.date()
    except (TypeError, ValueError, IndexError):
        pass

    return None


def _doc_published_str(doc: dict[str, Any]) -> str:
    return str(
        doc.get("published")
        or doc.get("date")
        or doc.get("created_at")
        or ""
    ).strip()


def _violates_as_of(doc: dict[str, Any], cutoff: date | None) -> bool:
    """Return True strictly when a document has a valid date AFTER `cutoff`."""
    if cutoff is None:
        return False
    doc_dt = parse_date(_doc_published_str(doc))
    if doc_dt is None:
        return False
    return doc_dt > cutoff


# ── Canonicalization & Deduplication Helpers ───────────────────────

def canonical_url(url: str) -> str:
    """Normalize URL by removing fragments and common tracking query parameters."""
    raw = str(url or "").strip()
    if not raw:
        return ""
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


def canonical_title(text: str) -> str:
    """Normalize headline text by stripping trailing publisher suffixes and punctuation."""
    raw = str(text or "").split("\n", 1)[0].strip().lower()
    if not raw:
        return ""
    raw = re.sub(r"\s+[-|—]\s+[^-|—]{2,45}$", "", raw)
    raw = re.sub(r"[^\w\u4e00-\u9fff]+", " ", raw)
    return " ".join(raw.split())[:180]


def _normalize_doc(item: Any, fallback_idx: int = 0) -> dict[str, Any]:
    """Convert a dict or dataclass (e.g. `Article`) into a plain document dict."""
    if isinstance(item, dict):
        doc = dict(item)
    else:
        doc = {
            "title": getattr(item, "title", ""),
            "source": getattr(item, "source", ""),
            "link": getattr(item, "link", ""),
            "url": getattr(item, "link", "") or getattr(item, "url", ""),
            "published": getattr(item, "published", ""),
            "raw_summary": getattr(item, "raw_summary", ""),
            "condensed_summary": getattr(item, "condensed_summary", ""),
            "relevance_tag": getattr(item, "relevance_tag", ""),
            "ticker": getattr(item, "ticker", ""),
        }

    # Ensure url/link consistency
    url = str(doc.get("url") or doc.get("link") or doc.get("source_url") or "").strip()
    if url:
        doc["url"] = url
        doc.setdefault("link", url)

    # Extract ticker from relevance_tag when ticker is not explicitly set
    if not doc.get("ticker"):
        tag = str(doc.get("relevance_tag") or doc.get("relevance") or "")
        m = re.search(r"ticker(?:-search)?:([A-Za-z0-9._-]+)", tag, re.IGNORECASE)
        if m:
            doc["ticker"] = m.group(1).upper()
    else:
        doc["ticker"] = str(doc["ticker"]).strip().upper()

    # Ensure doc_id
    if not doc.get("doc_id"):
        if doc.get("node_id"):
            doc["doc_id"] = str(doc["node_id"])
        elif doc.get("id"):
            doc["doc_id"] = str(doc["id"])
        else:
            c_url = canonical_url(url)
            c_title = canonical_title(str(doc.get("title") or doc.get("text") or ""))
            seed = c_url or c_title or f"doc_{fallback_idx}"
            digest = hashlib.sha1(seed.encode("utf-8", errors="ignore")).hexdigest()[:12]
            doc["doc_id"] = f"doc_{digest}"

    return doc


def _doc_searchable_text(doc: dict[str, Any]) -> str:
    """Assemble searchable text across title, body, summary, quote, and section_path."""
    parts: list[str] = []
    title = str(doc.get("title") or "").strip()
    if title:
        # Repeat title once to naturally give headline matches a slight lexical lift
        parts.append(title)
        parts.append(title)
    for key in ("section_path", "text", "condensed_summary", "raw_summary", "summary", "quote"):
        val = str(doc.get(key) or "").strip()
        if val and val not in parts:
            parts.append(val)
    return "\n".join(parts)


def _aliases_for_ticker(ticker: str) -> list[str]:
    """Resolve company aliases lazily from numerical_validator, with offline fallback."""
    t_upper = str(ticker or "").strip().upper()
    if not t_upper:
        return []
    try:
        from utils.numerical_validator import company_names_for  # lazy optional import
        names = company_names_for(t_upper)
        if names:
            return list(names)
    except Exception:
        pass
    return list(_FALLBACK_TICKER_ALIASES.get(t_upper, ()))


def _matches_ticker(doc: dict[str, Any], wanted_ticker: str | None) -> bool:
    """
    Strict ticker matching:
    - If doc carries an explicit `ticker`, it MUST equal `wanted_ticker`.
    - If doc has no explicit `ticker`, it matches when `wanted_ticker` or a known
      company alias (English or CJK) appears in the doc's title or text.
    """
    if not wanted_ticker:
        return True
    wanted = wanted_ticker.strip().upper()
    if not wanted:
        return True

    doc_ticker = str(doc.get("ticker") or "").strip().upper()
    if not doc_ticker:
        tag = str(doc.get("relevance_tag") or doc.get("relevance") or "")
        m = re.search(r"ticker(?:-search)?:([A-Za-z0-9._-]+)", tag, re.IGNORECASE)
        if m:
            doc_ticker = m.group(1).upper()

    if doc_ticker:
        return doc_ticker == wanted

    blob = f"{doc.get('title') or ''} {doc.get('text') or ''} {doc.get('summary') or ''} {doc.get('raw_summary') or ''}"
    if not blob.strip():
        return False

    if re.search(rf"(?<![A-Za-z0-9]){re.escape(wanted)}(?![A-Za-z0-9])", blob, re.IGNORECASE):
        return True

    blob_lower = blob.lower()
    for alias in _aliases_for_ticker(wanted):
        if not alias:
            continue
        if any(ord(ch) > 127 for ch in alias):
            if alias in blob:
                return True
        else:
            if re.search(rf"(?<![A-Za-z0-9]){re.escape(alias.lower())}(?![A-Za-z0-9])", blob_lower):
                return True

    return False


# ── BM25+ Index ────────────────────────────────────────────────────

class BM25Index:
    """
    Pure-Python BM25+ lexical retriever (`k1=1.5`, `b=0.75`, `delta=0.5`) with
    hybrid ASCII + CJK bigram tokenization and strict `as_of_date` filtering.
    """

    def __init__(
        self,
        *,
        k1: float = 1.5,
        b: float = 0.75,
        delta: float = 0.5,
    ) -> None:
        self.k1 = float(k1)
        self.b = float(b)
        self.delta = float(delta)

        self._docs: list[dict[str, Any]] = []
        self._doc_term_freqs: list[Counter[str]] = []
        self._doc_lengths: list[int] = []
        self._df: Counter[str] = Counter()
        self._total_len: int = 0

    @property
    def size(self) -> int:
        return len(self._docs)

    def add_documents(self, docs: list[Any]) -> int:
        """Index a batch of document dicts (or `Article` objects). Returns count added."""
        added = 0
        for raw_doc in docs or []:
            doc = _normalize_doc(raw_doc, fallback_idx=len(self._docs))
            tokens = tokenize_hybrid(_doc_searchable_text(doc))
            tf = Counter(tokens)
            doc_len = len(tokens)

            self._docs.append(doc)
            self._doc_term_freqs.append(tf)
            self._doc_lengths.append(doc_len)
            self._total_len += doc_len
            for term in tf.keys():
                self._df[term] += 1
            added += 1
        return added

    def _idf(self, term: str) -> float:
        n = len(self._docs)
        df = self._df.get(term, 0)
        if n == 0 or df == 0:
            return 0.0
        # Standard non-negative BM25+ IDF: strictly > 0 even when df == N
        return math.log(1.0 + (n - df + 0.5) / (df + 0.5))

    def search(
        self,
        query: str,
        top_k: int = 10,
        *,
        ticker: str | None = None,
        as_of_date: str | None = None,
    ) -> list[dict[str, Any]]:
        """
        Score indexed documents using BM25+ and return top `top_k` hits.

        When `as_of_date` is provided, strictly excludes any document whose
        published date is after `as_of_date`.
        """
        if not query or not self._docs or top_k <= 0:
            return []

        raw_q_tokens = tokenize_hybrid(query)
        if not raw_q_tokens:
            return []

        # Downweight ultra-common stopwords when informative query tokens exist
        non_stop = [t for t in raw_q_tokens if t not in _BM25_STOPWORDS]
        use_downweight = bool(non_stop)
        q_counts = Counter(raw_q_tokens)

        cutoff = parse_date(as_of_date) if as_of_date else None
        avgdl = (self._total_len / len(self._docs)) if self._docs else 1.0
        if avgdl <= 0.0:
            avgdl = 1.0

        scored: list[tuple[float, int]] = []
        k1 = self.k1
        b = self.b
        delta = self.delta

        for idx, doc in enumerate(self._docs):
            if _violates_as_of(doc, cutoff):
                continue
            if not _matches_ticker(doc, ticker):
                continue

            tf_map = self._doc_term_freqs[idx]
            if not tf_map:
                continue
            dl = self._doc_lengths[idx]
            denom_norm = k1 * (1.0 - b + b * (dl / avgdl))

            score = 0.0
            for term, q_freq in q_counts.items():
                tf = tf_map.get(term, 0)
                if tf <= 0:
                    continue
                idf = self._idf(term)
                if idf <= 0.0:
                    continue
                term_weight = 0.15 if (use_downweight and term in _BM25_STOPWORDS) else 1.0
                # BM25+ TF component with lower-bound shift `delta`
                bm25_tf = ((tf * (k1 + 1.0)) / (tf + denom_norm)) + delta
                score += term_weight * idf * bm25_tf * (1.0 + 0.15 * (q_freq - 1))

            if score > 0.0:
                scored.append((score, idx))

        scored.sort(key=lambda pair: pair[0], reverse=True)

        results: list[dict[str, Any]] = []
        for score, idx in scored[:top_k]:
            hit = dict(self._docs[idx])
            hit["score"] = round(float(score), 4)
            hit["bm25_score"] = round(float(score), 4)
            hit["retrieval_method"] = "bm25"
            results.append(hit)

        return results


# ── Reciprocal Rank Fusion ─────────────────────────────────────────

def _fusion_key(item: dict[str, Any], id_key: str) -> str:
    val = item.get(id_key)
    if val is not None and str(val).strip():
        return str(val).strip()
    for fallback_key in ("doc_id", "node_id", "id"):
        fb = item.get(fallback_key)
        if fb is not None and str(fb).strip():
            return str(fb).strip()
    c_url = canonical_url(str(item.get("url") or item.get("link") or item.get("source_url") or ""))
    if c_url:
        return f"url:{c_url}"
    c_title = canonical_title(str(item.get("title") or item.get("text") or ""))
    if c_title:
        return f"title:{c_title}"
    return f"anon:{id(item)}"


def _merge_metadata(base: dict[str, Any], incoming: dict[str, Any]) -> dict[str, Any]:
    """Merge non-empty canonical metadata fields without clobbering existing values."""
    merged = dict(base)
    for k, v in incoming.items():
        if k in {"score", "rrf_score", "retrieval_method", "contributing_methods"}:
            continue
        existing = merged.get(k)
        if existing is None or existing == "" or existing == []:
            if v is not None and v != "" and v != []:
                merged[k] = v
    return merged


def reciprocal_rank_fusion(
    ranked_lists: list[list[dict[str, Any]]],
    *,
    k: int = 60,
    weights: list[float] | None = None,
    id_key: str = "doc_id",
) -> list[dict[str, Any]]:
    """
    Fuse arbitrary ranked lists using weighted Reciprocal Rank Fusion:
        score(d) = sum_i  w_i / (k + rank_i(d))

    Preserves canonical metadata across lists and tags `retrieval_method`:
    - `"hybrid_rrf"` when 2+ non-empty ranked lists are fused (or doc appears in 2+ lists)
    - preserves the single list's method (`"bm25"` / `"dense"` / `"page_index"`) when
      only a single non-empty list was supplied.
    """
    if not ranked_lists:
        return []

    if weights is not None and len(weights) != len(ranked_lists):
        raise ValueError("weights length must match ranked_lists length")
    eff_weights = [float(w) for w in weights] if weights is not None else [1.0] * len(ranked_lists)

    non_empty_list_count = sum(1 for lst in ranked_lists if lst)
    if non_empty_list_count == 0:
        return []

    rrf_scores: dict[str, float] = {}
    records: dict[str, dict[str, Any]] = {}
    methods_by_key: dict[str, list[str]] = {}
    hit_lists_count: dict[str, int] = {}

    for list_idx, ranked in enumerate(ranked_lists):
        if not ranked:
            continue
        w = eff_weights[list_idx]
        seen_in_list: set[str] = set()
        rank = 0
        for raw_item in ranked:
            item = _normalize_doc(raw_item, fallback_idx=rank)
            key = _fusion_key(item, id_key)
            if key in seen_in_list:
                continue
            seen_in_list.add(key)
            rank += 1

            rrf_scores[key] = rrf_scores.get(key, 0.0) + (w / (k + rank))
            hit_lists_count[key] = hit_lists_count.get(key, 0) + 1

            method = str(item.get("retrieval_method") or "").strip()
            if method:
                m_list = methods_by_key.setdefault(key, [])
                if method not in m_list:
                    m_list.append(method)

            if key not in records:
                records[key] = dict(item)
            else:
                records[key] = _merge_metadata(records[key], item)

    ordered_keys = sorted(rrf_scores.keys(), key=lambda key: rrf_scores[key], reverse=True)

    fused: list[dict[str, Any]] = []
    for key in ordered_keys:
        rec = dict(records[key])
        score = round(float(rrf_scores[key]), 6)
        methods = methods_by_key.get(key, [])

        rec["rrf_score"] = score
        rec["score"] = score
        rec["contributing_methods"] = list(methods)

        if non_empty_list_count >= 2 or hit_lists_count.get(key, 0) >= 2:
            rec["retrieval_method"] = "hybrid_rrf"
        elif len(methods) == 1:
            rec["retrieval_method"] = methods[0]
        else:
            rec["retrieval_method"] = "hybrid_rrf"

        fused.append(rec)

    return fused


# ── Recency Decay & Zero-Lookahead Filter ──────────────────────────

def apply_recency_decay(
    hits: list[dict[str, Any]],
    *,
    reference_date: str | None = None,
    as_of_date: str | None = None,
    half_life_days: float = 14.0,
    blend: float = 0.2,
) -> list[dict[str, Any]]:
    """
    Smoothly boost fresher documents without overriding strong exact matches,
    and STRICTLY filter out any document with `published > as_of_date` when
    `as_of_date` is set.

    Adjusted score formula (scale-invariant across BM25+, RRF, and cosine scores):
        adjusted = base_score * ((1 - blend) + blend * exp(-ln(2) * age_days / half_life_days))
    """
    if not hits:
        return []

    cutoff = (
        parse_date(as_of_date)
        if as_of_date
        else (parse_date(reference_date) if reference_date else None)
    )
    ref_dt = parse_date(reference_date) if reference_date else cutoff

    # Strictly remove any future-dated documents first
    eligible: list[tuple[dict[str, Any], date | None]] = []
    for hit in hits:
        doc_dt = parse_date(_doc_published_str(hit))
        if cutoff is not None and doc_dt is not None and doc_dt > cutoff:
            continue
        eligible.append((hit, doc_dt))

    if not eligible:
        return []

    # When neither reference_date nor as_of_date is supplied, anchor decay at
    # the newest document date in the result set (keeps historical tests deterministic).
    if ref_dt is None:
        dated = [dt for _, dt in eligible if dt is not None]
        ref_dt = max(dated) if dated else datetime.now(timezone.utc).date()

    clamped_blend = max(0.0, min(1.0, float(blend)))
    hl = max(0.1, float(half_life_days))
    ln2 = math.log(2.0)

    adjusted: list[dict[str, Any]] = []
    for hit, doc_dt in eligible:
        out = dict(hit)
        base_score = float(out.get("score") or 0.0)
        if doc_dt is None:
            decay = 0.5
        else:
            age_days = max(0.0, float((ref_dt - doc_dt).days))
            decay = math.exp(-ln2 * age_days / hl)

        multiplier = (1.0 - clamped_blend) + clamped_blend * decay
        new_score = base_score * multiplier
        out["recency_decay"] = round(decay, 4)
        out["score"] = round(new_score, 6)
        adjusted.append(out)

    adjusted.sort(key=lambda item: float(item.get("score") or 0.0), reverse=True)
    return adjusted


# ── End-to-End Hybrid Search ───────────────────────────────────────

def _dedupe_canonical(hits: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Deduplicate hits by canonical URL and canonical headline title."""
    kept: list[dict[str, Any]] = []
    seen_urls: set[str] = set()
    seen_titles: set[str] = set()

    for hit in hits:
        c_url = canonical_url(str(hit.get("url") or hit.get("link") or hit.get("source_url") or ""))
        c_title = canonical_title(str(hit.get("title") or hit.get("text") or ""))

        if c_url and c_url in seen_urls:
            continue
        if c_title and c_title in seen_titles:
            continue

        if c_url:
            seen_urls.add(c_url)
        if c_title:
            seen_titles.add(c_title)
        kept.append(hit)

    return kept


def hybrid_search(
    query: str,
    *,
    corpus: list[Any],
    dense_hits: list[dict[str, Any]] | None = None,
    ticker: str | None = None,
    as_of_date: str | None = None,
    top_k: int = 8,
) -> list[dict[str, Any]]:
    """
    End-to-end hybrid retrieval combining BM25+ over `corpus` with optional
    `dense_hits` via Reciprocal Rank Fusion, canonical URL/title deduplication,
    strict ticker + `as_of_date <= cutoff` filtering, and smooth recency decay.
    """
    if not query or top_k <= 0:
        return []

    cutoff = parse_date(as_of_date) if as_of_date else None
    candidate_k = max(top_k * 3, 20)

    # 1. BM25+ lexical retrieval over corpus
    bm25_hits: list[dict[str, Any]] = []
    if corpus:
        index = BM25Index()
        index.add_documents(corpus)
        bm25_hits = index.search(
            query,
            top_k=candidate_k,
            ticker=ticker,
            as_of_date=as_of_date,
        )

    # 2. Filter & normalize dense vector hits (if supplied)
    filtered_dense: list[dict[str, Any]] = []
    if dense_hits:
        for idx, raw_hit in enumerate(dense_hits):
            doc = _normalize_doc(raw_hit, fallback_idx=idx)
            if _violates_as_of(doc, cutoff):
                continue
            if not _matches_ticker(doc, ticker):
                continue
            doc.setdefault("retrieval_method", "dense")
            if "dense_score" not in doc and "score" in doc:
                doc["dense_score"] = doc["score"]
            filtered_dense.append(doc)
        filtered_dense.sort(key=lambda h: float(h.get("score") or 0.0), reverse=True)
        filtered_dense = filtered_dense[:candidate_k]

    if not bm25_hits and not filtered_dense:
        return []

    # 3. Reciprocal Rank Fusion
    ranked_lists: list[list[dict[str, Any]]] = []
    if bm25_hits:
        ranked_lists.append(bm25_hits)
    if filtered_dense:
        ranked_lists.append(filtered_dense)

    fused = reciprocal_rank_fusion(ranked_lists, k=60)

    # 4. Canonical URL / title deduplication
    deduped = _dedupe_canonical(fused)

    # 5. Smooth recency decay + strict as_of_date enforcement
    reranked = apply_recency_decay(
        deduped,
        reference_date=as_of_date or None,
        as_of_date=as_of_date or None,
        half_life_days=14.0,
        blend=0.2,
    )

    return reranked[:top_k]


__all__ = [
    "tokenize_hybrid",
    "parse_date",
    "canonical_url",
    "canonical_title",
    "BM25Index",
    "reciprocal_rank_fusion",
    "apply_recency_decay",
    "hybrid_search",
]
