# tracewise-sdk (Python)

Send every AI call to [Tracewise](https://tracewise-web.vercel.app): which models you tried, which one answered, fallbacks, latency, tokens and cost.

- **No dependencies.** Only the Python standard library (3.9+).
- **Never slows your app.** Traces are queued and sent by a background thread, in batches.
- **Never breaks your app.** If Tracewise is down, traces are dropped, never raised.
- **Private by default.** Emails, phone numbers and API keys are masked before anything leaves your app.

## Install

```bash
pip install tracewise-sdk
```

Until it's on PyPI, install from GitHub:

```bash
pip install "git+https://github.com/kksingh069/tracewise#subdirectory=packages/sdk-python"
```

## Use

```python
import os
from tracewise import Tracewise

tw = Tracewise(api_key=os.environ["TRACEWISE_API_KEY"])

with tw.trace("roadmap_draft", user=user.id, prompt_version="planner v2") as span:
    span.set_input({"prompt": prompt})
    for model in ["gemini-3.8-flash", "gemini-3.7-flash"]:
        try:
            answer = span.attempt(
                model,
                lambda: client.models.generate_content(model=model, contents=prompt),
                provider="gemini",
                tokens=lambda r: (r.usage_metadata.prompt_token_count, r.usage_metadata.candidates_token_count),
            )
            break
        except Exception:
            continue  # this model failed: try the next one
    span.set_output(answer.text)
```

Wrap **each model you try** with `span.attempt()`. Then a call that failed on one model and succeeded on the next shows up as a *fallback*, with the time it cost.

### As a decorator

```python
@tw.traced("summarise_ticket", prompt_version="v3")
def summarise(ticket, span=None):          # add a `span` argument if you want it
    span.set_user(ticket.customer_id)
    return span.attempt("gemini-3.5-flash-lite", lambda: call_model(ticket.text))
```

The return value is saved as the output.

### Async

```python
async with tw.trace("chat_reply") as span:
    reply = await span.attempt_async("gemini-3.7-flash", lambda: client.aio.models.generate_content(...))
```

### Scripts and serverless functions

Queued traces are sent at exit automatically. In a serverless function (AWS Lambda, Vercel), call `tw.flush()` before returning.

## Options

| Option | Default | What it does |
|---|---|---|
| `api_key` | — | Your project's key. Without it, nothing is sent (handy in tests). |
| `endpoint` | `https://tracewise-api-ten.vercel.app` | Where traces go. Change it if you run Tracewise yourself. |
| `flush_interval` | `2.0` | Send queued traces at least this often (seconds). |
| `max_batch` | `50` | …or as soon as this many are waiting. |
| `retries` | `2` | Retries on network errors, 429 and 5xx. Other 4xx are dropped. |
| `redact` | `True` | Mask emails, phone numbers and API keys before sending. |
| `debug` | `False` | Log dropped traces. |

## On the span

| Method | What it does |
|---|---|
| `attempt(model, call, provider=, tokens=)` | Wraps one model call. Records ok/failed, latency, HTTP status, tokens. Re-raises failures. |
| `attempt_async(...)` | The same for `async` clients. |
| `set_input(v)` / `set_output(v)` | Save the prompt and the answer. |
| `set_tokens(in, out)` | Save token counts yourself. |
| `set_prompt_version(v)` | Label which prompt you used, e.g. `"planner v2"`. |
| `set_user(id)` | Which of your users made the call (an id, never an email). |
| `set_tag(key, value)` | Anything else to filter by, e.g. `plan="pro"`. |

## Tests

```bash
python -m unittest discover -s tests
```

MIT License.
