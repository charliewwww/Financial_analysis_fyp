"""
Hierarchical PageIndex — VectifyAI-style tree indexing & navigation for SEC filings
and long financial documents.

Zero external dependencies (pure Python 3.12 stdlib). Builds a two-level+ hierarchy
of `SectionNode` -> `PageNode` from raw text or MarketPulse `sec_edgar.py` filing
dicts, preserving exact page numbers, character spans, section paths, extractive
summaries, keywords, and verbatim quotes.

Two-stage tree retrieval (`PageIndexTree.navigate`):
  Stage 1: Score section branches (top-level & child) using title, section_path,
           summary, and keyword lexical + bigram overlap.
  Stage 2: Score individual `PageNode`s within the winning branches and extract
           a concise verbatim quote (~220 chars) centered on the best sentence.
"""

from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass, field
from typing import Any


# ── Constants & Regex Patterns ─────────────────────────────────────

_STOPWORDS: frozenset[str] = frozenset({
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
    "can", "could", "did", "do", "does", "for", "from", "had", "has", "have",
    "he", "her", "his", "if", "in", "into", "is", "it", "its", "may", "might",
    "more", "most", "no", "not", "of", "on", "or", "our", "out", "over", "she",
    "should", "so", "some", "such", "than", "that", "the", "their", "them",
    "then", "there", "these", "they", "this", "those", "through", "to", "under",
    "up", "us", "was", "we", "were", "what", "when", "where", "which", "while",
    "who", "will", "with", "would", "you", "your", "also", "other", "about",
    "between", "during", "each", "including", "including", "within", "without",
})

# Explicit page markers: "--- Page 4 ---", "[Page 4]", or form feed "\f"
_PAGE_MARKER_LINE_RE = re.compile(
    r"^\s*(?:[-–—=*]{2,}\s*page\s+(\d{1,5})\s*[-–—=*]{2,}|\[\s*page\s+(\d{1,5})\s*\])\s*$",
    re.IGNORECASE,
)

# Inline page markers (when not on a standalone line)
_INLINE_PAGE_MARKER_RE = re.compile(
    r"(?:[-–—]{2,}\s*page\s+(\d{1,5})\s*[-–—]{2,}|\[\s*page\s+(\d{1,5})\s*\])",
    re.IGNORECASE,
)

# Markdown headings: # Title, ## Subtitle, ### Sub-subtitle
_MD_HEADING_RE = re.compile(r"^\s*(#{1,6})\s+(.+?)\s*#*\s*$")

# SEC Item headings: Item 1, Item 1A, Item 2, Item 7, Item 7A, Item 8, Item 2.02, etc.
_SEC_ITEM_HEADING_RE = re.compile(
    r"^\s*(?:PART\s+[IVX]+\s*[-–—:\.]\s*)?"
    r"(Item\s+\d{1,2}[A-Za-z]?(?:\.\d{1,2})?)"
    r"(?:\s*[\.\-–—:]\s*(.+?))?\s*$",
    re.IGNORECASE,
)

# Standalone well-known SEC section titles when not prefixed by "Item N"
_SEC_NAMED_HEADING_RE = re.compile(
    r"^\s*("
    r"Management(?:'s|’s)?\s+Discussion\s+(?:and|&)\s+Analysis(?:\s+of\s+[\w\s,&'-]{0,80})?|"
    r"Risk\s+Factors|"
    r"Business\s+Overview|"
    r"Quantitative\s+and\s+Qualitative\s+Disclosures\s+About\s+Market\s+Risk|"
    r"Financial\s+Statements\s+and\s+Supplementary\s+Data|"
    r"Results\s+of\s+Operations|"
    r"Liquidity\s+and\s+Capital\s+Resources"
    r")\s*$",
    re.IGNORECASE,
)

_ASCII_TOKEN_RE = re.compile(r"[a-z0-9]+(?:[._-][a-z0-9]+)*")
_CJK_SEQ_RE = re.compile(r"[\u4e00-\u9fff]+")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?。！？])\s+|\n+")

# Canonical SEC item label prefixes for sec_edgar.py section tags
_TAG_TO_SEC_ITEM: dict[str, str] = {
    "business": "Item 1",
    "risk_factors": "Item 1A",
    "properties": "Item 2",
    "mda": "Item 7",
    "market_risk": "Item 7A",
    "financials": "Item 8",
}


# ── Dataclasses ────────────────────────────────────────────────────

@dataclass
class PageNode:
    """A single indexed page-sized chunk anchored to a hierarchical section path."""

    node_id: str
    doc_id: str
    title: str
    section_path: str
    page_number: int
    text: str
    summary: str
    char_start: int
    char_end: int
    source_url: str = ""
    ticker: str = ""
    filing_type: str = ""
    published: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "node_id": self.node_id,
            "doc_id": self.doc_id,
            "title": self.title,
            "section_path": self.section_path,
            "page_number": self.page_number,
            "text": self.text,
            "summary": self.summary,
            "char_start": self.char_start,
            "char_end": self.char_end,
            "source_url": self.source_url,
            "ticker": self.ticker,
            "filing_type": self.filing_type,
            "published": self.published,
        }


@dataclass
class SectionNode:
    """A structural section node in the PageIndex hierarchy."""

    section_id: str
    title: str
    section_path: str
    start_page: int
    end_page: int
    summary: str
    keywords: list[str] = field(default_factory=list)
    children: list[SectionNode] = field(default_factory=list)
    pages: list[PageNode] = field(default_factory=list)

    def all_pages(self) -> list[PageNode]:
        """Collect all PageNodes under this section and its descendant sections."""
        collected: list[PageNode] = list(self.pages)
        for child in self.children:
            collected.extend(child.all_pages())
        return collected

    def to_toc_dict(self) -> dict[str, Any]:
        """Compact outline entry suitable for agentic tree navigation."""
        total_pages_here = len(self.all_pages())
        return {
            "section_id": self.section_id,
            "title": self.title,
            "section_path": self.section_path,
            "start_page": self.start_page,
            "end_page": self.end_page,
            "summary": self.summary,
            "keywords": list(self.keywords),
            "page_count": total_pages_here,
            "children": [child.to_toc_dict() for child in self.children],
        }


@dataclass
class PageIndexTree:
    """Root hierarchical index over an SEC filing or long document."""

    doc_id: str
    title: str
    ticker: str
    filing_type: str
    published: str
    source_url: str
    root_sections: list[SectionNode] = field(default_factory=list)
    total_pages: int = 0

    def all_pages(self) -> list[PageNode]:
        """Return all PageNodes across the tree in document order."""
        pages: list[PageNode] = []
        for sec in self.root_sections:
            pages.extend(sec.all_pages())
        pages.sort(key=lambda p: (p.page_number, p.char_start))
        return pages

    def table_of_contents(self) -> list[dict[str, Any]]:
        """Compact tree outline for agentic tree navigation."""
        return [sec.to_toc_dict() for sec in self.root_sections]

    def navigate(self, query: str, top_k: int = 3) -> list[dict[str, Any]]:
        """
        Two-stage VectifyAI-style PageIndex tree retrieval.

        Stage 1: Score top-level and child sections by title, section_path,
                 summary, and keyword lexical + bigram overlap, selecting
                 the highest-scoring branches.
        Stage 2: Score PageNodes inside the winning branches and extract a
                 concise verbatim quote (~220 chars) centered on the best
                 matching sentence.
        """
        if not query or not query.strip() or not self.root_sections or top_k <= 0:
            return []

        q_tokens = _tokenize_for_index(query)
        q_content = [t for t in q_tokens if t not in _STOPWORDS] or q_tokens
        if not q_content:
            return []
        q_set = set(q_content)
        q_bigrams = set(_word_bigrams(q_content))
        q_lower = query.strip().lower()

        # ── Stage 1: Score every SectionNode in the tree ──────────
        section_scores: dict[str, float] = {}
        all_sections: list[SectionNode] = []

        def _walk_score(node: SectionNode, parent_prior: float = 0.0) -> float:
            all_sections.append(node)
            own_score = _score_section(node, q_set, q_bigrams, q_lower)
            inherited = own_score + 0.35 * parent_prior
            child_best = 0.0
            for child in node.children:
                c_score = _walk_score(child, inherited)
                if c_score > child_best:
                    child_best = c_score
            effective = max(inherited, 0.7 * child_best + 0.3 * inherited)
            section_scores[node.section_id] = effective
            return effective

        for root in self.root_sections:
            _walk_score(root, 0.0)

        # Pick winning branches that directly own pages
        paged_sections = [s for s in all_sections if s.pages]
        if not paged_sections:
            return []

        paged_sections.sort(
            key=lambda s: (section_scores.get(s.section_id, 0.0), -s.start_page),
            reverse=True,
        )

        positive_branches = [
            s for s in paged_sections if section_scores.get(s.section_id, 0.0) > 0.0
        ]
        branch_budget = max(4, top_k * 2)
        winning_branches = positive_branches[:branch_budget]
        fallback_branches = [s for s in paged_sections if s not in winning_branches]

        # ── Stage 2: Score PageNodes inside winning branches ──────
        candidates: list[tuple[float, PageNode]] = []
        seen_node_ids: set[str] = set()

        def _evaluate_branches(branches: list[SectionNode], branch_weight: float) -> None:
            for sec in branches:
                s_score = section_scores.get(sec.section_id, 0.0)
                for page in sec.pages:
                    if page.node_id in seen_node_ids:
                        continue
                    seen_node_ids.add(page.node_id)
                    p_score = _score_page(page, q_set, q_bigrams, q_lower)
                    if p_score <= 0.0 and s_score <= 0.0:
                        continue
                    # Combine Stage 2 page relevance with Stage 1 branch signal
                    combined = p_score * 0.75 + min(1.0, s_score) * branch_weight
                    if p_score <= 0.0:
                        # Section title matched, but body had zero lexical hits -> dampen strongly
                        combined *= 0.25
                    if combined > 0.0:
                        candidates.append((combined, page))

        if winning_branches:
            _evaluate_branches(winning_branches, branch_weight=0.25)

        # Graceful fallback: if winning branches yielded fewer than top_k strong hits,
        # inspect remaining sections so facts buried under generic titles are still found.
        if len(candidates) < top_k and fallback_branches:
            _evaluate_branches(fallback_branches, branch_weight=0.10)

        if not candidates:
            return []

        candidates.sort(key=lambda item: (item[0], -item[1].page_number), reverse=True)

        results: list[dict[str, Any]] = []
        for score, page in candidates[:top_k]:
            quote = _extract_verbatim_quote(page.text, q_set, q_bigrams, target_chars=220)
            results.append({
                "node_id": page.node_id,
                "doc_id": page.doc_id,
                "title": page.title,
                "section_path": page.section_path,
                "page_number": page.page_number,
                "quote": quote,
                "text": page.text,
                "score": round(float(score), 4),
                "source_url": page.source_url,
                "ticker": page.ticker,
                "filing_type": page.filing_type,
                "published": page.published,
                "retrieval_method": "page_index",
            })

        return results


# ── Builders ───────────────────────────────────────────────────────

def build_page_index(
    text: str,
    *,
    doc_id: str,
    title: str,
    ticker: str = "",
    filing_type: str = "",
    published: str = "",
    source_url: str = "",
    chars_per_page: int = 2400,
) -> PageIndexTree:
    """
    Parse a long financial document or SEC filing into a hierarchical PageIndexTree.

    Detects:
      - Explicit page markers (`--- Page N ---`, `[Page N]`, form-feed `\\f`)
      - SEC `Item 1`, `Item 1A`, `Item 2`, `Item 7`, `Item 7A`, `Item 8` (and 8-K items)
      - Markdown `#`, `##`, `###` headings
      - Fallback page chunking at `chars_per_page` along paragraph/sentence boundaries
    """
    clean_doc_id = str(doc_id or "doc").strip()
    clean_title = str(title or clean_doc_id).strip()
    clean_ticker = str(ticker or "").strip().upper()
    clean_ftype = str(filing_type or "").strip()
    clean_pub = str(published or "").strip()
    clean_url = str(source_url or "").strip()
    page_limit = max(300, int(chars_per_page or 2400))

    raw = str(text or "")
    if not raw.strip():
        return PageIndexTree(
            doc_id=clean_doc_id,
            title=clean_title,
            ticker=clean_ticker,
            filing_type=clean_ftype,
            published=clean_pub,
            source_url=clean_url,
            root_sections=[],
            total_pages=0,
        )

    # Check whether the document contains explicit page delimiters
    has_explicit_pages = (
        "\f" in raw
        or _INLINE_PAGE_MARKER_RE.search(raw) is not None
    )

    # Parse into linear stream of structural events while preserving exact char offsets
    root_sections: list[SectionNode] = []
    section_stack: list[tuple[int, SectionNode]] = []
    sec_counter = 0
    page_counter = 0
    current_explicit_page = 1

    # Buffer for accumulating text under the active section and page
    buf_lines: list[str] = []
    buf_start: int | None = None
    buf_end: int = 0
    buf_page_num: int = 1
    active_section: SectionNode | None = None

    def _new_section(level: int, heading_title: str) -> SectionNode:
        nonlocal sec_counter
        sec_counter += 1
        while section_stack and section_stack[-1][0] >= level:
            section_stack.pop()
        if section_stack:
            parent = section_stack[-1][1]
            sec_path = f"{parent.section_path} > {heading_title}"
            node = SectionNode(
                section_id=f"{clean_doc_id}_sec_{sec_counter}",
                title=heading_title,
                section_path=sec_path,
                start_page=0,
                end_page=0,
                summary="",
            )
            parent.children.append(node)
        else:
            node = SectionNode(
                section_id=f"{clean_doc_id}_sec_{sec_counter}",
                title=heading_title,
                section_path=heading_title,
                start_page=0,
                end_page=0,
                summary="",
            )
            root_sections.append(node)
        section_stack.append((level, node))
        return node

    def _ensure_section() -> SectionNode:
        nonlocal active_section
        if active_section is None:
            active_section = _new_section(1, clean_title or "Document Overview")
        return active_section

    def _flush_buffer() -> None:
        nonlocal buf_lines, buf_start, buf_end, page_counter
        if not buf_lines:
            buf_start = None
            return
        joined = "\n".join(buf_lines).strip()
        start_offset = buf_start if buf_start is not None else 0
        end_offset = max(start_offset, buf_end)
        buf_lines = []
        buf_start = None
        if not joined:
            return

        sec = _ensure_section()
        if has_explicit_pages:
            # Keep content tied to its explicit page number; only split if huge
            if len(joined) <= int(page_limit * 1.5):
                chunks = [(joined, start_offset, end_offset)]
            else:
                chunks = _split_text_with_offsets(joined, start_offset, page_limit)
            for chunk_idx, (chunk_text, c_start, c_end) in enumerate(chunks):
                page_counter += 1
                p_num = buf_page_num + chunk_idx if len(chunks) > 1 else buf_page_num
                sec.pages.append(
                    PageNode(
                        node_id=f"{clean_doc_id}_p{p_num}_{page_counter}",
                        doc_id=clean_doc_id,
                        title=clean_title,
                        section_path=sec.section_path,
                        page_number=p_num,
                        text=chunk_text,
                        summary=_extractive_summary(chunk_text, max_chars=240),
                        char_start=c_start,
                        char_end=min(len(raw), c_end),
                        source_url=clean_url,
                        ticker=clean_ticker,
                        filing_type=clean_ftype,
                        published=clean_pub,
                    )
                )
        else:
            chunks = _split_text_with_offsets(joined, start_offset, page_limit)
            for chunk_text, c_start, c_end in chunks:
                page_counter += 1
                sec.pages.append(
                    PageNode(
                        node_id=f"{clean_doc_id}_p{page_counter}",
                        doc_id=clean_doc_id,
                        title=clean_title,
                        section_path=sec.section_path,
                        page_number=page_counter,
                        text=chunk_text,
                        summary=_extractive_summary(chunk_text, max_chars=240),
                        char_start=c_start,
                        char_end=min(len(raw), c_end),
                        source_url=clean_url,
                        ticker=clean_ticker,
                        filing_type=clean_ftype,
                        published=clean_pub,
                    )
                )

    # Walk the raw text line-by-line while tracking exact character offsets
    cursor = 0
    seen_any_content_before_ff = False
    for raw_line in raw.splitlines(keepends=True):
        line_start = cursor
        cursor += len(raw_line)

        # Handle form-feed (\f) boundaries inside the line
        if "\f" in raw_line:
            parts = raw_line.split("\f")
            sub_cursor = line_start
            for idx, part in enumerate(parts):
                if idx > 0:
                    _flush_buffer()
                    if seen_any_content_before_ff:
                        current_explicit_page += 1
                    buf_page_num = current_explicit_page
                stripped_part = part.strip("\r\n")
                if stripped_part.strip():
                    seen_any_content_before_ff = True
                    heading = _detect_heading(stripped_part)
                    if heading is not None:
                        _flush_buffer()
                        h_level, h_title = heading
                        active_section = _new_section(h_level, h_title)
                        buf_page_num = current_explicit_page
                    else:
                        if buf_start is None:
                            buf_start = sub_cursor
                            buf_page_num = current_explicit_page
                        buf_lines.append(stripped_part)
                        buf_end = sub_cursor + len(part)
                sub_cursor += len(part) + 1  # +1 for '\f'
            continue

        line_clean = raw_line.rstrip("\r\n")
        stripped = line_clean.strip()

        # Check explicit standalone page marker
        pm = _PAGE_MARKER_LINE_RE.match(stripped)
        if pm:
            _flush_buffer()
            page_str = pm.group(1) or pm.group(2)
            current_explicit_page = max(1, int(page_str))
            buf_page_num = current_explicit_page
            continue

        # Check inline page marker at start of a line (e.g. "[Page 3] Item 7...")
        inline_pm = _INLINE_PAGE_MARKER_RE.match(stripped)
        if inline_pm:
            _flush_buffer()
            page_str = inline_pm.group(1) or inline_pm.group(2)
            current_explicit_page = max(1, int(page_str))
            buf_page_num = current_explicit_page
            remainder = stripped[inline_pm.end():].strip()
            if not remainder:
                continue
            stripped = remainder
            line_clean = remainder

        # Check heading (Markdown or SEC Item)
        heading = _detect_heading(stripped)
        if heading is not None:
            _flush_buffer()
            h_level, h_title = heading
            active_section = _new_section(h_level, h_title)
            buf_page_num = current_explicit_page
            seen_any_content_before_ff = True
            continue

        # Regular content line
        if stripped:
            seen_any_content_before_ff = True
            if buf_start is None:
                buf_start = line_start
                buf_page_num = current_explicit_page
            buf_lines.append(line_clean)
            buf_end = cursor
        elif buf_lines:
            # Preserve paragraph separation inside the active buffer
            buf_lines.append("")
            buf_end = cursor

    _flush_buffer()

    # Roll up start_page, end_page, summaries, and keywords bottom-up
    def _finalize_section(sec: SectionNode) -> None:
        for child in sec.children:
            _finalize_section(child)

        pages_here = sec.all_pages()
        if pages_here:
            sec.start_page = min(p.page_number for p in pages_here)
            sec.end_page = max(p.page_number for p in pages_here)
        else:
            sec.start_page = 0
            sec.end_page = 0

        # Synthesize summary from own pages or children
        if sec.pages:
            sec.summary = _extractive_summary(
                " ".join(p.summary or p.text[:400] for p in sec.pages[:2]),
                max_chars=280,
            )
        elif sec.children:
            child_bits = [
                f"{c.title}: {c.summary[:100]}" if c.summary else c.title
                for c in sec.children[:3]
            ]
            sec.summary = _extractive_summary(" ; ".join(child_bits), max_chars=280)
        else:
            sec.summary = sec.title

        # Extract representative keywords from title + pages
        keyword_corpus = sec.title + " " + " ".join(p.text[:1500] for p in pages_here[:4])
        sec.keywords = _extract_keywords(keyword_corpus, max_keywords=10)

    # Prune completely empty trailing sections (e.g. a lone heading with no pages or children)
    def _prune_empty(sections: list[SectionNode]) -> list[SectionNode]:
        kept: list[SectionNode] = []
        for s in sections:
            s.children = _prune_empty(s.children)
            if s.pages or s.children:
                kept.append(s)
        return kept

    root_sections = _prune_empty(root_sections)
    for root in root_sections:
        _finalize_section(root)

    all_pages_list: list[PageNode] = []
    for root in root_sections:
        all_pages_list.extend(root.all_pages())

    distinct_pages = {p.page_number for p in all_pages_list}
    total_pages = len(distinct_pages)

    return PageIndexTree(
        doc_id=clean_doc_id,
        title=clean_title,
        ticker=clean_ticker,
        filing_type=clean_ftype,
        published=clean_pub,
        source_url=clean_url,
        root_sections=root_sections,
        total_pages=total_pages,
    )


def build_page_index_from_filing(
    filing: dict[str, Any],
    *,
    chars_per_page: int = 2400,
) -> PageIndexTree:
    """
    Build a PageIndexTree directly from a MarketPulse `sec_edgar.py` filing dict.

    Supports dicts shaped like:
        {
            "ticker": "NVDA",
            "company": "NVIDIA Corp",
            "type": "10-K",
            "date": "2025-02-26",
            "url": "https://www.sec.gov/...",
            "description": "Annual Report",
            "text_sections": [{"name": "...", "tag": "mda", "text": "..."}],
        }
    Also falls back gracefully when a filing has raw `"text"` instead of `"text_sections"`,
    or an `"error"` key.
    """
    if not isinstance(filing, dict) or "error" in filing:
        return PageIndexTree(
            doc_id="invalid_filing",
            title="",
            ticker=str((filing or {}).get("ticker") or "").upper(),
            filing_type=str((filing or {}).get("type") or ""),
            published=str((filing or {}).get("date") or ""),
            source_url=str((filing or {}).get("url") or ""),
            root_sections=[],
            total_pages=0,
        )

    ticker = str(filing.get("ticker") or filing.get("company") or "").strip().upper()
    ftype = str(filing.get("type") or filing.get("filing_type") or "Filing").strip()
    date = str(filing.get("date") or filing.get("published") or "").strip()
    url = str(filing.get("url") or filing.get("source_url") or "").strip()
    description = str(filing.get("description") or "").strip()
    accession = str(filing.get("accession_number") or "").strip()

    raw_id_parts = [p for p in (ticker, ftype, date, accession[:10] if accession else "") if p]
    doc_id = re.sub(r"[^A-Za-z0-9._-]+", "_", "_".join(raw_id_parts)) or "sec_filing"
    title = f"{ticker} {ftype} ({date})".strip() if date else f"{ticker} {ftype}".strip()
    if description and description.lower() not in title.lower():
        title = f"{title} — {description}" if title else description

    sections = filing.get("text_sections") or []
    parts: list[str] = []

    if sections:
        for sec in sections:
            if not isinstance(sec, dict):
                continue
            sec_text = str(sec.get("text") or "").strip()
            if not sec_text:
                continue
            sec_name = str(sec.get("name") or sec.get("tag") or "Section").strip()
            sec_tag = str(sec.get("tag") or "").strip().lower()

            # Add canonical SEC Item prefix when known and not already present in sec_name
            item_prefix = _TAG_TO_SEC_ITEM.get(sec_tag, "")
            if item_prefix and not re.match(r"(?i)^item\s+\d", sec_name):
                heading_label = f"{item_prefix}. {sec_name}"
            else:
                heading_label = sec_name

            # Avoid duplicating if sec_text already begins with the exact same Item/heading
            first_line = sec_text.splitlines()[0].strip() if sec_text else ""
            if _detect_heading(first_line) is not None and (
                sec_name.lower() in first_line.lower()
                or (item_prefix and item_prefix.lower() in first_line.lower())
            ):
                parts.append(sec_text)
            else:
                parts.append(f"# {heading_label}\n{sec_text}")
    elif filing.get("text"):
        parts.append(str(filing["text"]))

    assembled = "\n\n".join(parts)
    return build_page_index(
        assembled,
        doc_id=doc_id,
        title=title,
        ticker=ticker,
        filing_type=ftype,
        published=date,
        source_url=url,
        chars_per_page=chars_per_page,
    )


# ── Internal Helpers ───────────────────────────────────────────────

def _detect_heading(line: str) -> tuple[int, str] | None:
    """Detect Markdown or SEC Item headings and return (level, clean_title)."""
    stripped = line.strip()
    if not stripped or len(stripped) > 160:
        return None

    # Markdown headings (#, ##, ###)
    md = _MD_HEADING_RE.match(stripped)
    if md:
        level = len(md.group(1))
        title = _clean_heading_title(md.group(2))
        if not title:
            return None
        # Normalize top-level SEC Item prefixed with '#' to level 1
        return (level, title)

    # SEC Item headings: "Item 7. Management's Discussion & Analysis"
    sec_m = _SEC_ITEM_HEADING_RE.match(stripped)
    if sec_m:
        # Guard against prose sentences like "Item 7 discusses our revenue growth in detail..."
        item_code = re.sub(r"\s+", " ", sec_m.group(1)).strip()
        # Normalize capitalization: "ITEM 1A" -> "Item 1A"
        item_code = "Item " + item_code[4:].strip().upper()
        rest = (sec_m.group(2) or "").strip()
        if rest:
            # Skip full prose sentences ending with a period after many words
            if len(rest.split()) > 16 and rest.endswith("."):
                return None
            # Strip trailing page number from TOC-like lines
            rest = re.sub(r"\s+\d{1,4}\s*$", "", rest).strip()
            title = f"{item_code} — {_clean_heading_title(rest)}" if rest else item_code
        else:
            title = item_code
        return (1, title)

    # Standalone canonical SEC section titles
    named_m = _SEC_NAMED_HEADING_RE.match(stripped)
    if named_m:
        return (1, _clean_heading_title(named_m.group(1)))

    return None


def _clean_heading_title(raw_title: str) -> str:
    cleaned = re.sub(r"\s+", " ", raw_title).strip()
    cleaned = cleaned.strip("-–—:| ")
    return cleaned[:140]


def _split_text_with_offsets(
    text: str,
    base_offset: int,
    chars_per_page: int,
) -> list[tuple[str, int, int]]:
    """Split text into ~chars_per_page chunks along paragraph/sentence boundaries."""
    n = len(text)
    if n <= chars_per_page:
        return [(text, base_offset, base_offset + n)]

    chunks: list[tuple[str, int, int]] = []
    pos = 0
    while pos < n:
        remaining = n - pos
        if remaining <= chars_per_page:
            piece = text[pos:].strip()
            if piece:
                chunks.append((piece, base_offset + pos, base_offset + n))
            break

        target_end = pos + chars_per_page
        # Prefer paragraph break, then sentence break, then whitespace
        lo = pos + int(chars_per_page * 0.55)
        cut = text.rfind("\n\n", lo, target_end)
        if cut != -1:
            split_at = cut + 2
        else:
            cut = text.rfind("\n", lo, target_end)
            if cut != -1:
                split_at = cut + 1
            else:
                # Try sentence boundary
                best_sent = -1
                for sep in (". ", "! ", "? ", "。", "！", "？"):
                    idx = text.rfind(sep, lo, target_end)
                    if idx > best_sent:
                        best_sent = idx + len(sep)
                if best_sent != -1:
                    split_at = best_sent
                else:
                    ws = text.rfind(" ", lo, target_end)
                    split_at = ws + 1 if ws != -1 else target_end

        piece = text[pos:split_at].strip()
        if piece:
            chunks.append((piece, base_offset + pos, base_offset + split_at))
        pos = split_at
        while pos < n and text[pos].isspace():
            pos += 1

    return chunks


def _tokenize_for_index(text: str) -> list[str]:
    """Tokenize ASCII words/tickers/hyphenated codes + overlapping CJK bigrams."""
    if not text:
        return []
    tokens: list[str] = []
    lower = text.lower()
    for m in _ASCII_TOKEN_RE.finditer(lower):
        tok = m.group(0)
        if tok:
            tokens.append(tok)
    for m in _CJK_SEQ_RE.finditer(text):
        seq = m.group(0)
        if len(seq) == 1:
            tokens.append(seq)
        else:
            for i in range(len(seq) - 1):
                tokens.append(seq[i : i + 2])
    return tokens


def _word_bigrams(tokens: list[str]) -> list[str]:
    if len(tokens) < 2:
        return []
    return [f"{tokens[i]} {tokens[i + 1]}" for i in range(len(tokens) - 1)]


def _extract_keywords(text: str, max_keywords: int = 10) -> list[str]:
    """Extract distinctive lexical keywords from a section's text."""
    tokens = _tokenize_for_index(text)
    counts: Counter[str] = Counter()
    for tok in tokens:
        if tok in _STOPWORDS:
            continue
        if len(tok) < 2 and not _CJK_SEQ_RE.match(tok):
            continue
        if tok.isdigit() and len(tok) <= 3:
            continue
        counts[tok] += 1
    return [tok for tok, _ in counts.most_common(max_keywords)]


def _extractive_summary(text: str, max_chars: int = 240) -> str:
    """Create a concise deterministic extractive summary from the opening sentences."""
    cleaned = re.sub(r"\s+", " ", (text or "")).strip()
    if not cleaned:
        return ""
    if len(cleaned) <= max_chars:
        return cleaned
    sentences = [s.strip() for s in _SENTENCE_SPLIT_RE.split(cleaned) if s.strip()]
    out_parts: list[str] = []
    used = 0
    for sent in sentences:
        if used + len(sent) + (1 if out_parts else 0) <= max_chars:
            out_parts.append(sent)
            used += len(sent) + (1 if len(out_parts) > 1 else 0)
        else:
            if not out_parts:
                cut = sent.rfind(" ", 0, max_chars - 3)
                out_parts.append((sent[:cut] if cut > max_chars // 2 else sent[: max_chars - 3]).rstrip() + "...")
            break
    return " ".join(out_parts)


def _overlap_score(
    q_set: set[str],
    q_bigrams: set[str],
    field_tokens: list[str],
) -> float:
    """Compute normalized lexical + bigram overlap in [0.0, 1.0]."""
    if not q_set or not field_tokens:
        return 0.0
    f_set = set(field_tokens)
    uni_hits = len(q_set & f_set)
    if uni_hits == 0:
        return 0.0
    uni_recall = uni_hits / len(q_set)

    bi_bonus = 0.0
    if q_bigrams:
        f_bigrams = set(_word_bigrams(field_tokens))
        bi_hits = len(q_bigrams & f_bigrams)
        bi_bonus = 0.35 * (bi_hits / len(q_bigrams))

    return min(1.0, uni_recall + bi_bonus)


def _score_section(
    sec: SectionNode,
    q_set: set[str],
    q_bigrams: set[str],
    q_lower: str,
) -> float:
    """Stage 1 section relevance score from title, section_path, keywords, and summary."""
    title_toks = _tokenize_for_index(sec.title)
    path_toks = _tokenize_for_index(sec.section_path)
    summary_toks = _tokenize_for_index(sec.summary)
    kw_toks = list(sec.keywords)

    s_title = _overlap_score(q_set, q_bigrams, title_toks)
    s_path = _overlap_score(q_set, q_bigrams, path_toks)
    s_kw = _overlap_score(q_set, set(), kw_toks)
    s_sum = _overlap_score(q_set, q_bigrams, summary_toks)

    phrase_bonus = 0.0
    if len(q_lower) >= 4 and (
        q_lower in sec.title.lower()
        or q_lower in sec.section_path.lower()
        or q_lower in sec.summary.lower()
    ):
        phrase_bonus = 0.20

    raw = 0.38 * s_title + 0.22 * s_path + 0.22 * s_kw + 0.18 * s_sum + phrase_bonus
    return min(1.0, raw)


def _score_page(
    page: PageNode,
    q_set: set[str],
    q_bigrams: set[str],
    q_lower: str,
) -> float:
    """Stage 2 page relevance score using saturated TF overlap + bigram + phrase signals."""
    body_toks = _tokenize_for_index(page.text)
    if not body_toks:
        return 0.0

    counts = Counter(body_toks)
    matched_terms = [t for t in q_set if counts[t] > 0]
    if not matched_terms:
        return 0.0

    # Term coverage (fraction of distinct query terms matched)
    coverage = len(matched_terms) / len(q_set)

    # Saturated TF strength across matched terms (prevents single-word spam)
    tf_strength = sum(
        (counts[t] / (counts[t] + 1.5)) for t in matched_terms
    ) / len(q_set)

    # Bigram / phrase proximity bonus
    bi_score = 0.0
    if q_bigrams:
        body_bigrams = set(_word_bigrams(body_toks))
        bi_score = len(q_bigrams & body_bigrams) / len(q_bigrams)

    phrase_bonus = 0.15 if (len(q_lower) >= 4 and q_lower in page.text.lower()) else 0.0

    # Small path reinforcement
    path_toks = _tokenize_for_index(page.section_path)
    path_overlap = _overlap_score(q_set, q_bigrams, path_toks)

    score = 0.45 * coverage + 0.25 * tf_strength + 0.15 * bi_score + 0.15 * path_overlap + phrase_bonus
    return min(1.0, score)


def _extract_verbatim_quote(
    text: str,
    q_set: set[str],
    q_bigrams: set[str],
    *,
    target_chars: int = 220,
) -> str:
    """
    Extract a concise verbatim quote (~220 chars) centered on the highest-scoring
    sentence in `text`.
    """
    raw = (text or "").strip()
    if not raw:
        return ""
    if len(raw) <= target_chars:
        return re.sub(r"\s+", " ", raw)

    # Split into sentences while keeping readable single-space formatting
    sentences = [
        re.sub(r"\s+", " ", s).strip()
        for s in _SENTENCE_SPLIT_RE.split(raw)
        if s and s.strip()
    ]
    if not sentences:
        return re.sub(r"\s+", " ", raw[:target_chars]).strip()

    best_idx = 0
    best_score = -1.0
    for idx, sent in enumerate(sentences):
        toks = _tokenize_for_index(sent)
        sc = _overlap_score(q_set, q_bigrams, toks)
        # Prefer informative sentences over tiny fragments
        if len(sent) < 25:
            sc *= 0.6
        if sc > best_score:
            best_score = sc
            best_idx = idx

    best_sent = sentences[best_idx]

    # If the best sentence fits comfortably, optionally include the adjacent sentence
    # when both fit inside target_chars.
    if len(best_sent) <= target_chars:
        combined = best_sent
        if best_idx + 1 < len(sentences):
            candidate = f"{combined} {sentences[best_idx + 1]}"
            if len(candidate) <= target_chars:
                combined = candidate
        if len(combined) < target_chars * 0.65 and best_idx - 1 >= 0:
            candidate = f"{sentences[best_idx - 1]} {combined}"
            if len(candidate) <= target_chars:
                combined = candidate
        return combined

    # Long sentence: center a ~target_chars window around the first matched query term
    sent_lower = best_sent.lower()
    anchor = -1
    for term in sorted(q_set, key=len, reverse=True):
        pos = sent_lower.find(term)
        if pos != -1:
            anchor = pos
            break
    if anchor == -1:
        anchor = 0

    half = target_chars // 2
    start = max(0, anchor - half)
    end = min(len(best_sent), start + target_chars)
    if end - start < target_chars:
        start = max(0, end - target_chars)

    # Snap cleanly to word boundaries when cutting mid-sentence
    if start > 0:
        space_after = best_sent.find(" ", start, min(len(best_sent), start + 24))
        if space_after != -1:
            start = space_after + 1
    if end < len(best_sent):
        space_before = best_sent.rfind(" ", max(start + 40, end - 24), end)
        if space_before != -1:
            end = space_before

    snippet = best_sent[start:end].strip()
    if start > 0:
        snippet = "..." + snippet
    if end < len(best_sent):
        snippet = snippet + "..."
    return snippet


__all__ = [
    "PageNode",
    "SectionNode",
    "PageIndexTree",
    "build_page_index",
    "build_page_index_from_filing",
]
