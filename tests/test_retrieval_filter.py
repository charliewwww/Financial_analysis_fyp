"""Ticker retrieval filters. No Chroma process."""

from vectordb.chroma_store import filter_retrieved_hits, retrieval_where


def test_where_uses_ticker_and_not_general_sector():
    assert retrieval_where("general", ["CRWD"]) == {"ticker": "CRWD"}
    assert retrieval_where("general", None) is None
    assert retrieval_where("ai_semiconductors", None) == {"sector_id": "ai_semiconductors"}


def test_keeps_the_right_ticker_and_drops_duplicates_and_weak_scores():
    hits = [
        {"ticker": "CRWD", "title": "CrowdStrike update", "link": "https://a", "score": 0.7, "text": "a"},
        {"ticker": "CRWD", "title": "CrowdStrike update", "link": "https://a", "score": 0.6, "text": "dup"},
        {"ticker": "NVDA", "title": "Other company", "link": "https://b", "score": 0.8, "text": "b"},
        {"ticker": "CRWD", "title": "Weak", "link": "https://c", "score": 0.2, "text": "c"},
        {"ticker": "CRWD", "title": "Second story", "link": "https://d", "score": 0.5, "text": "d"},
    ]
    kept, dropped = filter_retrieved_hits(hits, tickers=["CRWD"], kind="news")
    titles = [hit["title"] for hit in kept]
    assert titles == ["CrowdStrike update", "Second story"]
    assert dropped == 1
    assert all(hit["ticker"] == "CRWD" for hit in kept)


def test_past_analyses_are_capped_at_two():
    hits = [
        {"ticker": "NVDA", "title": f"note {i}", "link": f"https://n{i}", "score": 0.9 - i * 0.05, "text": str(i)}
        for i in range(4)
    ]
    kept, _dropped = filter_retrieved_hits(hits, tickers=["NVDA"], kind="analyses")
    assert len(kept) == 2
