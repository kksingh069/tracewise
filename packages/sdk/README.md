# tracewise-js

Send every AI call — prompt, response, latency, tokens and **every fallback between models** — to [Tracewise](https://tracewise-web.vercel.app).

- **Never slows your app:** traces are queued and sent in the background, in batches.
- **Never breaks your app:** if Tracewise is down, traces are dropped. Your errors and results are unchanged.
- **Masks private data first:** emails, phone numbers and API keys become `[email]`, `[phone]`, `[secret]`.
- No dependencies. Node 18+.

```
npm install tracewise-js
```

Get an API key: sign in at [tracewise-web.vercel.app](https://tracewise-web.vercel.app), create a project, then **Settings → Create key**. Full docs: [tracewise-web.vercel.app/docs](https://tracewise-web.vercel.app/docs).

## Use it

```js
import { createTracewise } from "tracewise-js";

const tw = createTracewise({ apiKey: process.env.TRACEWISE_API_KEY });

const plan = await tw.trace("roadmap_draft", async (span) => {
  span.setInput({ prompt });
  span.setPromptVersion("planner v2");

  for (const model of ["gemini-3.8-flash", "gemini-3.7-flash"]) {
    try {
      // Wrap each model you try. Failures are recorded, then re-thrown to your loop.
      return await span.attempt(model, () => callGemini(model, prompt), {
        provider: "gemini",
        tokens: (res) => ({ input: res.usage?.input, output: res.usage?.output }),
      });
    } catch {
      // fall through to the next model
    }
  }
  throw new Error("All models failed");
});
```

The value your function returns is saved as the output (or call `span.setOutput()`).

## Why `span.attempt()` matters

If you only wrap the outer call, Tracewise sees one success and never sees the 429 before it. Wrap **each model you try** and the dashboard shows the real story: *gemini-3.8-flash → 429 rate limit → gemini-3.7-flash → 200*.

## Serverless (Vercel, Netlify, AWS Lambda)

A serverless function can be frozen as soon as it responds, before the background send. Flush before you return:

```js
const result = await tw.trace("roadmap_draft", run);
await tw.flush(); // or: waitUntil(tw.flush()) where your platform supports it
return Response.json(result);
```

## Options

| Option | Default | Meaning |
|---|---|---|
| `apiKey` | — | Your project's key (`tw_live_…`). Without it the SDK does nothing. |
| `endpoint` | `https://tracewise-api-ten.vercel.app` | Where to send traces |
| `flushIntervalMs` | `2000` | Send queued traces at least this often |
| `maxBatch` | `50` | …or as soon as this many are queued |
| `retries` | `2` | Retries on network errors, 429 and 5xx (not other 4xx) |
| `timeoutMs` | `5000` | Give up on one send after this long |
| `redact` | `true` | Mask emails, phone numbers and secrets |
| `debug` | `false` | Log dropped traces to the console |

## Span methods

`setInput(v)` · `setOutput(v)` · `setTokens(input, output)` · `setPromptVersion(v)` · `setUser(id)` · `setTag(key, value)` · `attempt(model, fn, { provider, tokens })`

## Other languages

No SDK for your language yet? Send traces with any HTTP client — see [the HTTP API](https://tracewise-web.vercel.app/docs#http).

## License

MIT
