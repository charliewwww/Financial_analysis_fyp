"""Reuse one stock's news and prices across the four analysts.

A batch starts four runs for the same ticker. Each run used to fetch the
same headlines and the same quotes. This cache keeps a successful fetch for
about 30 minutes. An empty result is not stored, so a widened refetch can
try again. Under pytest the cache is off unless a test turns it on.
"""

from __future__ import annotations

import contextvars
import copy
import logging
import os
import threading
import time
from contextlib import contextmanager
from typing import Callable, Iterator

logger = logging.getLogger(__name__)
TTL_SECONDS = 30 * 60
INFLIGHT_WAIT_TIMEOUT_SECONDS = 120.0

_lock = threading.Lock()
_entries: dict[tuple, tuple[float, object]] = {}
_inflight: dict[tuple, threading.Event] = {}
_FORCE = False
_PIT_AS_OF_DATE: contextvars.ContextVar[str] = contextvars.ContextVar(
    "_PIT_AS_OF_DATE", default=""
)


def get_pit_as_of_date() -> str:
    """Return the active point-in-time cutoff date, or '' when running live."""
    return _PIT_AS_OF_DATE.get()


@contextmanager
def pit_mode(as_of_date: str) -> Iterator[str]:
    """Activate point-in-time scope for the current execution context."""
    cutoff = str(as_of_date or "").strip()
    token = _PIT_AS_OF_DATE.set(cutoff)
    try:
        yield cutoff
    finally:
        _PIT_AS_OF_DATE.reset(token)


def cache_bypassed() -> bool:
    return bool(os.environ.get("PYTEST_CURRENT_TEST")) and not _FORCE


def clear_shared_fetch_cache() -> None:
    with _lock:
        _entries.clear()
        _inflight.clear()


def cached_call(
    kind: str,
    key: tuple,
    loader: Callable[[], object],
    *,
    as_of_date: str | None = None,
):
    """Return a deep copy of a recent fetch, or call loader once per scoped key."""
    if cache_bypassed():
        return loader()
    scope = (as_of_date or "").strip() or get_pit_as_of_date().strip() or "live"
    token = (kind, scope, key)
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
            signalled = waiter.wait(timeout=INFLIGHT_WAIT_TIMEOUT_SECONDS)
            if not signalled:
                logger.warning(
                    "Shared fetch wait timed out after %.1fs for %s — fetching directly",
                    INFLIGHT_WAIT_TIMEOUT_SECONDS,
                    kind,
                )
                return loader()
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
