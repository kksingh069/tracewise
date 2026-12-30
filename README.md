# Tracewise

**Every AI call, in plain sight.** Tracewise records each AI call your app makes: the prompt, the response, which models were tried, which one answered, latency, tokens and cost at paid rates. You can find slow calls, catch silent fallbacks and test prompts before your users notice anything.

Built for apps that run on free-tier models (Gemini, Groq, Ollama). Free and open source (MIT).

**[Open Tracewise](https://tracewise-web.vercel.app)** · [Case study](https://tracewise-web.vercel.app/case-study) · [Docs](https://tracewise-web.vercel.app/docs) · [API health](https://tracewise-api-ten.vercel.app/health)

![Tracewise overview dashboard](docs/images/overview.png)

<sub>Screenshots use sample data from a local test run.</sub>

## What it does

| | |
|---|---|
| **Traces** | Every call with its prompt, answer, tokens, user and prompt version. Filters, search and CSV export. |
| **Fallback timeline** | Each model a call tried, in order, with the error (429, timeout) and the time it cost. |
| **Overview** | Calls, success rate, p95 latency, tokens, cost at paid rates, endpoints and plain-language insights. |
| **Users & sessions** | Which users make the most calls, hit the most errors and cost the most. |
| **Investigator** | When an alert fires, a report says what broke, since when, for whom, and whether it is the AI company, your prompt or your traffic. No AI is used for it. **Suggest a fix** writes a better prompt and proves it: both prompts run on your real failed calls, and only a winner can be approved. |
| **Prompts** | Compare prompt versions on real traffic. The **Prompt Lab** suggests the cheapest model that answers well and a shorter prompt. **Evals** check versions against your own inputs and rules. |
| **Alerts & budgets** | Slack or Discord messages when error rate, latency or fallbacks cross a line, or a monthly budget runs low. |
| **Teams** | Owner, member and viewer roles, with an audit log of who changed what. |
| **Admin** | For whoever runs the server: sign-ups per day, active people, GitHub vs Google, projects and traces per account. Never anyone's prompts. |
| **Privacy** | The SDKs mask emails, phone numbers and keys before anything leaves your app. Traces are kept 7, 30 or 90 days. |

<table>
<tr>
<td><img src="docs/images/trace-detail.png" alt="One trace with its fallback timeline"></td>
<td><img src="docs/images/prompt-lab.png" alt="Prompt Lab result"></td>
</tr>
<tr>
<td align="center"><sub>One call: the first model hit a rate limit, the second answered</sub></td>
<td align="center"><sub>Prompt Lab: cheapest good model and a shorter prompt</sub></td>
</tr>
<tr>
<td><img src="docs/images/traces.png" alt="Traces list"></td>
<td><img src="docs/images/prompt-versions.png" alt="Prompt versions compared"></td>
</tr>
<tr>
<td align="center"><sub>Traces with filters</sub></td>
<td align="center"><sub>Prompt versions compared on real calls</sub></td>
</tr>
</table>

## How it fits together

```mermaid
flowchart LR
  A["Your app<br/>+ Tracewise SDK<br/>(JavaScript or Python)"] -- "HTTPS + API key<br/>(in the background)" --> B["Tracewise API<br/>Express 5 on Vercel"]
  B -- "SQL" --> C[("Postgres<br/>Neon")]
  D["Dashboard<br/>Next.js 16 on Vercel"] -- "/api/... (same site)" --> B
  B -- "alerts" --> E["Slack / Discord"]
  B -- "Prompt Lab, evals & fixes" --> F["Gemini API"]
  G["Vercel cron<br/>(daily)"] --> B
```

- The SDK never sits between your app and the model. It only watches the call and sends a summary afterwards, in batches, so your users never wait for it, and if Tracewise is down nothing breaks.
- Every number on the dashboard comes from a SQL function in `api/db/migrations/`, so the logic lives in one place and is tested.
- The dashboard talks only to its own website address; `/api/...` is forwarded to the API, so the sign-in cookie is never "third-party".

## Add it to your app

**JavaScript** (Node 18+, zero dependencies), from [`packages/sdk`](packages/sdk):

```js
import { createTracewise } from "tracewise-js";

const tw = createTracewise({ apiKey: process.env.TRACEWISE_API_KEY });

const plan = await tw.trace("roadmap_draft", async (span) => {
  span.setInput({ prompt });
  for (const model of ["gemini-3.8-flash", "gemini-3.7-flash"]) {
    try {
      return await span.attempt(model, () => callGemini(model, prompt), { provider: "gemini" });
    } catch {} // try the next model
  }
  throw new Error("All models failed");
});
```

**Python** (3.9+, standard library only), from [`packages/sdk-python`](packages/sdk-python):

```bash
pip install tracewise-sdk     # once published; until then: pip install "git+https://github.com/kksingh069/tracewise#subdirectory=packages/sdk-python"
```

```python
from tracewise import Tracewise

tw = Tracewise(api_key=os.environ["TRACEWISE_API_KEY"])

with tw.trace("roadmap_draft", user=user_id) as span:
    answer = span.attempt("gemini-3.7-flash", lambda: call_gemini(prompt), provider="gemini")
```

Get the API key in Tracewise → your project → Settings → API keys. The full guide is on the [docs page](https://tracewise-web.vercel.app/docs).

## Run it yourself

You need **Node.js 20.19 or newer** and a free [Neon](https://neon.tech) Postgres database.

**1. Backend**

```bash
cd api
npm install
cp env.example .env          # Windows: copy env.example .env
```

Fill in `api/.env`:

| Setting | Needed? | Where it comes from |
|---|---|---|
| `DATABASE_URL` | Yes | Neon → your project → Connect |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Yes (for sign-in) | GitHub → Settings → Developer settings → OAuth Apps. Callback: `http://localhost:3000/api/auth/github/callback` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | Google Cloud → Credentials → OAuth client (Web). Callback: `http://localhost:3000/api/auth/google/callback` |
| `GEMINI_API_KEY` | Optional | Free key from [Google AI Studio](https://aistudio.google.com/apikey). Turns on the Prompt Lab, evals and suggested fixes |
| `GROQ_API_KEY` | Optional | Free key from [Groq](https://console.groq.com/keys). The Lab then asks Groq first and uses Gemini as the backup |
| `CRON_SECRET` | Optional | Any long random string. Protects the daily job |
| `ADMIN_USER_IDS` | Optional | Your Tracewise user id (see `/api/v1/me` after signing in). Opens the admin page at `/app/admin` |

```bash
npm run migrate              # creates the tables and SQL functions
npm run dev                  # API on http://localhost:4000
```

Check it: http://localhost:4000/health should say `"database":"connected"`.

**2. Dashboard** (second terminal)

```bash
cd web
npm install
cp env.example .env.local    # Windows: copy env.example .env.local
npm run dev                  # http://localhost:3000
```

**3. Deploy** (optional): import the repo into Vercel twice, once with root folder `api`, once with `web`. Put the same settings in each project's Environment Variables, and set `API_URL` in the web project to the API's address.

## Tests

| Where | Command | Tests |
|---|---|---|
| `api/` | `npm test` | 105, on an in-memory Postgres (PGlite), no database needed |
| `packages/sdk/` | `npm test` | 10 |
| `packages/sdk-python/` | `python -m unittest discover -s tests` | 12 |

## Folders

| Folder | What it is | Tech |
|---|---|---|
| `api/` | Receives traces, serves the dashboard's data, sends alerts | Express 5, plain SQL, Neon Postgres, zod |
| `web/` | Landing page, docs and dashboard | Next.js 16 (JavaScript), Tailwind CSS v4 |
| `packages/sdk/` | JavaScript SDK | No dependencies |
| `packages/sdk-python/` | Python SDK | No dependencies |
| `docs/` | How it works and why | Markdown |

## Docs

- [Case study](https://tracewise-web.vercel.app/case-study): the problem, the design and the hard parts
- [Architecture](docs/ARCHITECTURE.md): the pieces and how a trace flows through them
- [Database](docs/DATABASE.md): every table and why it exists
- [Decisions](docs/DECISIONS.md): the choices made and the reasons
- [Roadmap](docs/ROADMAP.md): phases and what's done
- [Study guide](docs/STUDY_GUIDE.md): plain-language explanation of everything

## License

MIT · Built by [Krishna Kant Singh](https://www.linkedin.com/in/krishna-kant2/)
