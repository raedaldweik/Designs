"""Bounded background job execution with cooperative cancellation."""
from __future__ import annotations

import contextvars
import logging
import threading
import traceback
from concurrent.futures import Future, ThreadPoolExecutor

log = logging.getLogger("datashield.jobs")

_executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="datashield-job")
_lock = threading.Lock()
_cancel: dict[str, threading.Event] = {}
_futures: dict[str, Future] = {}

# Test hook: called after every processed chunk with (run_id, stage). Never set in production.
chunk_hook = None


class Cancelled(Exception):
    pass


def cancel_event(run_id: str) -> threading.Event:
    with _lock:
        return _cancel.setdefault(run_id, threading.Event())


def request_cancel(run_id: str) -> None:
    cancel_event(run_id).set()


def is_running(run_id: str) -> bool:
    with _lock:
        fut = _futures.get(run_id)
    return bool(fut and not fut.done())


def submit(run_id: str, fn, *args) -> None:
    event = cancel_event(run_id)
    event.clear()

    def runner():
        try:
            fn(run_id, event, *args)
        except Exception as exc:  # noqa: BLE001 - job functions handle their own failures; this is a last resort
            # Log type and code locations only: exception messages could echo data values.
            frames = traceback.extract_tb(exc.__traceback__)
            where = " <- ".join(f"{f.name}:{f.lineno}" for f in frames[-4:])
            log.error("job crashed run=%s type=%s at=%s", run_id, type(exc).__name__, where)

    # the job acts as whoever started it, so its audit entries carry that identity
    ctx = contextvars.copy_context()
    with _lock:
        _futures[run_id] = _executor.submit(ctx.run, runner)


def wait_idle(timeout: float = 60.0) -> None:
    """Block until every submitted job has finished (used by tests and demo reset)."""
    with _lock:
        futures = list(_futures.values())
    for fut in futures:
        try:
            fut.result(timeout=timeout)
        except Exception:  # noqa: BLE001
            pass


def cancel_all() -> None:
    with _lock:
        events = list(_cancel.values())
    for e in events:
        e.set()


def safe_error(exc: BaseException, stage: str) -> dict:
    """Error payload that never echoes exception text (it could contain data values)."""
    return {"code": f"{stage.upper()}_ERROR",
            "message": f"The {stage} stage failed unexpectedly ({type(exc).__name__}). No partial result was published. Retry is safe."}
