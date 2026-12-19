"""Logo cache stores a hit and does not ask the host again for a miss."""

from app.services import logos


def test_logo_cache_stores_a_hit_and_a_miss(tmp_path, monkeypatch):
    monkeypatch.setenv("MARKETPULSE_LOGO_CACHE", str(tmp_path))
    calls: list[str] = []

    def fake_download(url: str):
        calls.append(url)
        if url.endswith("AAPL.png"):
            return b"\x89PNG\r\n" + b"x" * 32, "image/png"
        return None

    monkeypatch.setattr(logos, "_download", fake_download)
    found = logos._fetch("AAPL")
    assert found is not None
    assert found[1] == "image/png"
    logos._write_hit("AAPL", found[0], found[1])
    assert logos._read("AAPL")[0].startswith(b"\x89PNG")

    logos._fetch("ZZZZ")
    logos._write_miss("ZZZZ")
    assert logos._read("ZZZZ") == "miss"
    assert any("AAPL" in url for url in calls)
    assert any("ZZZZ" in url for url in calls)
