"""Reuse one stock's news and prices across the four analysts.

A batch starts four runs for the same ticker. Each run used to fetch the
same headlines and the same quotes. This cache keeps a successful fetch for
about 30 minutes. An empty result is not stored, so a widened refetch can
try again. Under pytest the cache is off unless a test turns it on.
"""

from __future__ import annotations

import copy
import os
import threading
import time
from typing import Callable

TTL_SECONDS = 30 * 60

_lock = threading.Lock()
_entries: dict[tuple, tuple[float, object]] = {}
_inflight: dict[tuple, threading.Event] = {}
_FORCE = False


def cache_bypassed() -> bool:
    return bool(os.environ.get("PYTEST_CURRENT_TEST")) and not _FORCE


def clear_shared_fetch_cache() -> None:
    with _lock:
        _entries.clear()
        _inflight.clear()


def cached_call(kind: str, key: tuple, loader: Callable[[], object]):
    """Return a deep copy of a recent fetch, or call loader once per key."""
    if cache_bypassed():
        return loader()
    token = (kind, key)
    while True:
        with _lock:
            hit = _entries.get(token)
            if hit is not None and (time.monotonic() - hit[0]) < TTL_SECONDS:
                return copy.deepcopy(hit[1])
            waiter = _inflight.get(token)
            if waiter is None:
                waiter = threading.Event()
                _inflight[token] = waiter
                owner = True
            else:
                owner = False
        if not owner:
            waiter.wait(timeout=120)
            continue
        try:
            value = loader()
            if value:
                with _lock:
                    _entries[token] = (time.monotonic(), copy.deepcopy(value))
            return value
        finally:
            with _lock:
                _inflight.pop(token, None)
            waiter.set()
