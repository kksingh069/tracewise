# Architecture

Tracewise has three parts: a small **SDK** inside your app, an **API** that stores traces, and a **web app** that shows them.

```
 Your app (e.g. Career OS)                Tracewise
 ┌──────────────────────────┐     HTTPS    ┌──────────────┐  SQL   ┌──────────────────┐
 │ trace("roadmap_draft",   │ ───────────▶ │  api/         │ ─────▶ │ Neon Postgres     │
 │   span => span.attempt(  │  batched,    │  Express 5    │        │ users, projects,  │
 │     "gemini-3.8", call)) │  API key     │  on Vercel    │ ◀───── │ api_keys, traces, │
 └──────────────────────────┘              └──────┬───────┘        │ attempts          │
                                                  │ JSON           └──────────────────┘
                                           ┌──────▼───────┐
                                           │  web/         │  ← you, in the browser
                                           │  Next.js 16   │
                                           └──────────────┘
```

## How one trace flows

1. Your app wraps an AI call: `trace("roadmap_draft", span => ...)`.
2. Inside, each model it tries is wrapped in `span.attempt(model, fn)`. A 429 on Gemini 3.8 followed by a success on Gemini 3.7 becomes **two attempts** — that's how fallbacks become visible.
3. The SDK masks emails, phone numbers and secrets, then queues the trace in memory. It **never blocks or breaks your app**: if Tracewise is down, the trace is dropped.
4. Every few seconds the SDK sends queued traces in one batch to `POST /v1/traces` with the project's API key.
5. The API checks the key (by its SHA-256 hash), validates the body, and inserts rows into `traces` and `attempts`.
6. The web app reads summaries (`/v1/projects/:id/stats`) and lists (`/v1/projects/:id/traces`) to draw the dashboard.

## Backend layout (`api/`)

```
api/
  src/
    index.js           entry: local server, or exported app for Vercel
    app.js             builds the Express app (security headers, CORS, JSON, routes)
    db.js              the `sql` tagged template (parameterised queries)
    routes/            one file per group of URLs
    middleware/        errors, auth (Phase 1), API-key check (Phase 2)
    models/            one file per table: the SQL for that table (Phase 1+)
  db/migrations/       numbered .sql files, run in order by scripts/migrate.js
  test/                node:test tests
```

**Rule:** routes never write SQL. A route validates input, calls a model function (`projects.listForUser(userId)`), and shapes the response. All SQL for a table lives in its model file.

## Frontend layout (`web/`)

```
web/src/
  app/                 pages (Next.js App Router)
  components/          UI pieces
  lib/api.js           fetch helper that calls the API
```

## Hosting

- Both apps on **Vercel** (free Hobby plan), as two projects with Root Directory `api` and `web`.
- The API runs in **Singapore (`sin1`)**, next to the Neon database, so each query is a short trip.
- No servers to keep awake: Vercel runs the API as a function on each request.
