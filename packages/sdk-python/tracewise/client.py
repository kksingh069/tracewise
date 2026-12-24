"""The Tracewise client: records AI calls and sends them in the background.

    from tracewise import Tracewise
    tw = Tracewise(api_key=os.environ["TRACEWISE_API_KEY"])

    with tw.trace("roadmap_draft", user="usr_1", prompt_version="planner v2") as span:
        span.set_input({"prompt": prompt})
        for model in ["gemini-3.8-flash", "gemini-3.7-flash"]:
            try:
                answer = span.attempt(model, lambda: call_model(model, prompt), provider="gemini")
                break
            except Exception:
                continue  # this model failed: the loop tries the next one

Rules this file follows (the same as the JavaScript SDK):
  1. Never slow your app down: traces are queued and sent by a background thread, in batches.
  2. Never break your app: if Tracewise is down, traces are dropped, never raised.
  3. Never leak private data: emails, phone numbers and secrets are masked first.
"""
from __future__ import annotations

import atexit
import inspect
import json
import logging
import threading
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from functools import wraps
from typing import Any, Callable, Optional

from .redact import redact

log = logging.getLogger("tracewise")

DEFAULT_ENDPOINT = "https://tracewise-api-ten.vercel.app"


def _status_of(err: BaseException) -> Optional[int]:
    for attr in ("status_code", "status", "http_status", "code"):
        v = getattr(err, attr, None)
        if isinstance(v, int) and 100 <= v < 600:
            return v
    resp = getattr(err, "response", None)
    v = getattr(resp, "status_code", None) or getattr(resp, "status", None)
    return v if isinstance(v, int) else None


def classify(err: BaseException) -> dict:
    """Turns an exception into {httpStatus, errorCode} for the dashboard."""
    status = _status_of(err)
    text = str(err).lower()
    if status == 429 or "rate limit" in text or "quota" in text:
        code = "rate_limit"
    elif isinstance(err, TimeoutError) or "timeout" in text or "timed out" in text:
        code = "timeout"
    elif status and status >= 500:
        code = "server_error"
    elif status in (401, 403):
        code = "auth_error"
    elif status and status >= 400:
        code = "bad_request"
    else:
        code = "error"
    return {"httpStatus": status, "errorCode": code}


def _ms(since: float) -> int:
    return max(0, round((time.perf_counter() - since) * 1000))


class Span:
    """One AI call. Created by `Tracewise.trace()`; you don't make it yourself."""

    def __init__(self, name: str, input: Any = None, user: Optional[str] = None,
                 prompt_version: Optional[str] = None, tags: Optional[dict] = None):
        self.name = str(name)[:120]
        self._input = input
        self._output: Any = None
        self._output_set = False
        self._tokens: tuple = (None, None)
        self._user = user
        self._prompt_version = prompt_version
        self._tags = dict(tags or {})
        self._attempts: list[dict] = []
        self._started_at = datetime.now(timezone.utc)
        self._t0 = time.perf_counter()

    # -- what you can set -------------------------------------------------
    def set_input(self, value: Any) -> None:
        self._input = value

    def set_output(self, value: Any) -> None:
        self._output, self._output_set = value, True

    def set_tokens(self, tokens_in: Optional[int], tokens_out: Optional[int]) -> None:
        self._tokens = (tokens_in, tokens_out)

    def set_user(self, user_id: str) -> None:
        """An id for the person using your app (never a name or an email)."""
        self._user = str(user_id)

    def set_prompt_version(self, version: str) -> None:
        self._prompt_version = version

    def set_tag(self, key: str, value: Any) -> None:
        self._tags[key] = value

    # -- wrapping model calls -------------------------------------------------
    def _record(self, model: str, provider: str, t0: float, result: Any = None,
                err: Optional[BaseException] = None, tokens: Optional[Callable] = None) -> None:
        entry: dict = {"provider": provider, "model": model, "latencyMs": _ms(t0)}
        if err is None:
            usage = None
            if tokens is not None:
                try:
                    usage = tokens(result)
                except Exception:  # a bad token reader must not break the call
                    usage = None
            t_in, t_out = (usage if isinstance(usage, (tuple, list)) else (None, None))
            entry.update(ok=True, httpStatus=200, tokensIn=t_in, tokensOut=t_out)
            if usage is not None:
                self.set_tokens(t_in, t_out)
        else:
            entry.update(ok=False, **classify(err))
        self._attempts.append(entry)

    def attempt(self, model: str, call: Callable[[], Any], provider: str = "unknown",
                tokens: Optional[Callable[[Any], tuple]] = None) -> Any:
        """Wraps ONE model call. Failures are recorded and re-raised, so your
        own fallback loop keeps working exactly as before.

        tokens: optional, reads (tokens_in, tokens_out) from the result.
        """
        t0 = time.perf_counter()
        try:
            result = call()
        except BaseException as err:
            self._record(model, provider, t0, err=err)
            raise
        self._record(model, provider, t0, result=result, tokens=tokens)
        return result

    async def attempt_async(self, model: str, call: Callable[[], Any], provider: str = "unknown",
                            tokens: Optional[Callable[[Any], tuple]] = None) -> Any:
        """Same as `attempt`, for `async` model clients: `call` returns an awaitable."""
        t0 = time.perf_counter()
        try:
            result = await call()
        except BaseException as err:
            self._record(model, provider, t0, err=err)
            raise
        self._record(model, provider, t0, result=result, tokens=tokens)
        return result

    # -- turning it into a trace ----------------------------------------------
    def _to_trace(self, error: Optional[BaseException], clean: Callable[[Any], Any]) -> dict:
        ok = next((a for a in reversed(self._attempts) if a["ok"]), None)
        failed_before = any(not a["ok"] for a in self._attempts)
        status = "error" if error else ("fallback" if failed_before and ok else "success")
        return {
            "id": str(uuid.uuid4()),
            "name": self.name,
            "status": status,
            "startedAt": self._started_at.isoformat().replace("+00:00", "Z"),
            "latencyMs": _ms(self._t0),
            "finalModel": ok["model"] if ok else None,
            "promptVersion": self._prompt_version,
            "input": clean(self._input),
            "output": None if error else clean(self._output),
            "error": clean(str(error))[:2000] if error else None,
            "tokensIn": self._tokens[0],
            "tokensOut": self._tokens[1],
            "userRef": self._user,
            "tags": self._tags,
            "attempts": self._attempts[:10],
        }


class _TraceContext:
    """`with tw.trace(...) as span:` — records the block as one trace."""

    def __init__(self, client: "Tracewise", span: Span):
        self._client, self.span = client, span

    def __enter__(self) -> Span:
        return self.span

    def __exit__(self, exc_type, exc, tb) -> bool:
        self._client._finish(self.span, exc)
        return False  # never swallow your exception

    async def __aenter__(self) -> Span:
        return self.span

    async def __aexit__(self, exc_type, exc, tb) -> bool:
        return self.__exit__(exc_type, exc, tb)


class Tracewise:
    """Create one per app and reuse it.

    api_key:        your project's key (tw_live_...). Without it, nothing is sent (handy in tests).
    endpoint:       where traces go; change it if you run Tracewise yourself.
    flush_interval: send queued traces at least this often (seconds).
    max_batch:      ...or as soon as this many are waiting.
    retries:        retries on network errors, 429 and 5xx. Other 4xx are dropped.
    redact:         mask emails, phone numbers and API keys before sending.
    """

    def __init__(self, api_key: Optional[str] = None, endpoint: Optional[str] = DEFAULT_ENDPOINT,
                 flush_interval: float = 2.0, max_batch: int = 50, max_queue: int = 1000,
                 timeout: float = 5.0, retries: int = 2, redact: bool = True, debug: bool = False):
        self.api_key = api_key or None
        # endpoint=None (e.g. os.environ.get("TRACEWISE_ENDPOINT")) means the default.
        self.endpoint = (endpoint or DEFAULT_ENDPOINT).rstrip("/")
        self.enabled = bool(self.api_key)
        self.flush_interval = flush_interval
        self.max_batch = max_batch
        self.max_queue = max_queue
        self.timeout = timeout
        self.retries = retries
        self._redact = redact
        self._debug = debug
        self._queue: list[dict] = []
        self._lock = threading.Lock()
        self._send_lock = threading.Lock()
        self._wake = threading.Event()
        self._stopped = False
        self._thread: Optional[threading.Thread] = None
        if self.enabled:
            atexit.register(self.flush)  # send what's left when the program ends
        else:
            self._log("disabled (no api_key) - traces will not be sent")

    # -- recording ------------------------------------------------------------
    def trace(self, name: str, input: Any = None, user: Optional[str] = None,
              prompt_version: Optional[str] = None, tags: Optional[dict] = None) -> _TraceContext:
        return _TraceContext(self, Span(name, input, user, prompt_version, tags))

    def traced(self, name: Optional[str] = None, **trace_kwargs):
        """Decorator: the whole function is one trace, and its return value the output.
        The span is passed in as the keyword argument `span` if the function accepts it."""

        def decorate(fn):
            label = name or fn.__name__
            takes_span = "span" in inspect.signature(fn).parameters

            if inspect.iscoroutinefunction(fn):
                @wraps(fn)
                async def run_async(*args, **kwargs):
                    async with self.trace(label, **trace_kwargs) as span:
                        if takes_span:
                            kwargs["span"] = span
                        result = await fn(*args, **kwargs)
                        if not span._output_set:
                            span.set_output(result)
                        return result
                return run_async

            @wraps(fn)
            def run(*args, **kwargs):
                with self.trace(label, **trace_kwargs) as span:
                    if takes_span:
                        kwargs["span"] = span
                    result = fn(*args, **kwargs)
                    if not span._output_set:
                        span.set_output(result)
                    return result
            return run

        return decorate

    def _finish(self, span: Span, error: Optional[BaseException]) -> None:
        if not self.enabled:
            return
        try:
            clean = redact if self._redact else (lambda v: v)
            self._enqueue(span._to_trace(error, clean))
        except Exception as e:  # never let tracing break the caller
            self._log(f"could not record trace: {e}")

    # -- sending --------------------------------------------------------------
    def _log(self, msg: str) -> None:
        if self._debug:
            log.warning("[tracewise] %s", msg)

    def _enqueue(self, trace: dict) -> None:
        with self._lock:
            self._queue.append(trace)
            if len(self._queue) > self.max_queue:
                self._queue = self._queue[-self.max_queue:]
            full = len(self._queue) >= self.max_batch
        self._start_thread()
        if full:
            self._wake.set()

    def _start_thread(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._thread = threading.Thread(target=self._loop, name="tracewise-sender", daemon=True)
        self._thread.start()

    def _loop(self) -> None:
        while not self._stopped:
            self._wake.wait(self.flush_interval)
            self._wake.clear()
            self.flush()

    def _post(self, batch: list[dict]) -> bool:
        body = json.dumps({"traces": batch}, default=str).encode()
        for attempt in range(self.retries + 1):
            req = urllib.request.Request(
                f"{self.endpoint}/v1/ingest/traces",
                data=body,
                method="POST",
                headers={"content-type": "application/json", "authorization": f"Bearer {self.api_key}"},
            )
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as res:
                    if 200 <= res.status < 300:
                        return True
            except urllib.error.HTTPError as e:
                # 4xx (except 429) won't get better by retrying: bad key, bad data, over the limit.
                if e.code != 429 and e.code < 500:
                    self._log(f"dropped {len(batch)} trace(s): HTTP {e.code}")
                    return False
            except Exception as e:
                self._log(f"send failed: {e}")
            if attempt < self.retries:
                time.sleep(0.5 * 2 ** attempt)
        self._log(f"dropped {len(batch)} trace(s) after {self.retries + 1} tries")
        return False

    def flush(self) -> None:
        """Sends everything queued now. Call it before a short script or a
        serverless function ends."""
        if not self.enabled:
            return
        with self._send_lock:
            while True:
                with self._lock:
                    # Up to 100 traces and ~800 KB per request (the server takes 1 MB).
                    batch, size = [], 0
                    while self._queue and len(batch) < 100:
                        n = len(json.dumps(self._queue[0], default=str))
                        if batch and size + n > 800_000:
                            break
                        batch.append(self._queue.pop(0))
                        size += n
                if not batch:
                    return
                self._post(batch)

    def shutdown(self) -> None:
        self._stopped = True
        self._wake.set()
        self.flush()

    @property
    def queued(self) -> int:
        with self._lock:
            return len(self._queue)
