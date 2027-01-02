# Tracewise Study Guide

Plain-language notes on how Tracewise works. Each phase adds a section. Read it before interviews.

---

## Part 1 - The big picture

Tracewise has three parts that talk to each other:

| Part | Folder | Job | Runs where |
|---|---|---|---|
| **Frontend** | `web/` | What you see in the browser: pages, buttons, charts | Your browser (code served by Next.js) |
| **Backend** | `api/` | The "brain": checks who you are, reads and writes data | A server (your laptop now, Vercel later) |
| **Database** | Neon | Stores everything permanently in tables | Neon's servers in Singapore |

**The golden rule:** the browser never talks to the database directly. It always goes **browser → backend → database**. The backend decides what each person is allowed to see.

```
Browser (web)  --HTTP-->  Backend (api)  --SQL-->  Database (Neon)
               <--JSON--                 <--rows--
```

- **HTTP** = how the browser and backend talk (the same thing that loads every website).
- **JSON** = the text format the backend replies in: `{ "ok": true }`.
- **SQL** = the language the backend uses to ask the database for data.

---

## Part 2 - What one request looks like

When the status page checks the backend, this happens:

1. `web/src/components/ApiStatus.js` runs `api("/health")` in your browser.
2. `web/src/lib/api.js` turns that into `fetch("http://localhost:4000/health")`.
3. The backend (`api/src/index.js`) receives it. Express (the backend library) passes it through each layer in `api/src/app.js`, top to bottom:
   - `helmet()` adds security headers to the reply.
   - `cors()` checks the request came from an allowed website (`WEB_ORIGIN`).
   - `express.json()` reads any JSON body.
   - It finds the matching route: `/health` → `api/src/routes/health.js`.
4. `health.js` runs `` sql`SELECT 1` `` (the smallest possible database question) to see if Neon answers.
5. It replies with JSON: `{ "ok": true, "database": "connected", "dbLatencyMs": 120 }`.
6. Back in the browser, `ApiStatus.js` turns the rows green.

If anything throws an error, `api/src/middleware/errors.js` catches it and sends a **safe** message, never the real error, which could contain passwords.

---

## Part 3 - Every Phase 0 file, explained

### Backend (`api/`)

| File | What it does |
|---|---|
| `package.json` | The project's ID card: name, packages it needs, and shortcut commands (`npm run dev`, `npm run migrate`, `npm test`) |
| `env.example` | A template listing the secret settings. You copy it to `.env` and fill it in. `.env` is never uploaded to GitHub. |
| `src/index.js` | The starting point. On your laptop it starts a server on port 4000. On Vercel it hands the app to Vercel instead. |
| `src/app.js` | Builds the app: security headers, CORS, JSON reading, routes, error handling. |
| `src/db.js` | The one place that connects to Neon. Gives us the `sql` helper. |
| `src/routes/health.js` | The `/health` address: "is the API up, and can it reach the database?" |
| `src/middleware/errors.js` | Turns any error into a safe JSON reply. Also handles 404 (route not found). |
| `db/migrations/001_init.sql` | Creates the 5 tables. |
| `scripts/migrate.js` | Runs migration files that haven't run yet (Part 4). |
| `test/health.test.js` | Automatic checks: `npm test` starts the app and checks 5 things. |
| `vercel.json` | Tells Vercel to run the backend in Singapore, next to the database. |

### Frontend (`web/`)

| File | What it does |
|---|---|
| `src/app/layout.js` | The frame around every page: fonts, page title. |
| `src/app/page.js` | The home page (`/`): headline + status card. |
| `src/app/globals.css` | Colours, fonts and animations, shared by every page. |
| `src/components/ApiStatus.js` | The three status rows. `"use client"` at the top means it runs in the browser, so it can call the API. |
| `src/lib/api.js` | A small helper for calling the backend, so every page does it the same way. |
| `env.example` | Template for `.env.local`: where the backend lives (`NEXT_PUBLIC_API_URL`). |

---

## Part 4 - Tables and migrations

**A table** is like an Excel sheet: columns are fixed (`id`, `name`, `created_at`), and each row is one record.

**A migration** is a `.sql` file that changes the database's structure. They live in `api/db/migrations/` and are numbered: `001_...`, `002_...`.

`npm run migrate` does this:
1. Connects to Neon using `DATABASE_URL` from `.env`.
2. Makes sure a logbook table, `schema_migrations`, exists.
3. Runs each `.sql` file **not yet in the logbook**, in number order.
4. Runs each file in a **transaction**: all of it works, or none of it is kept.
5. Writes the file name in the logbook so it never runs twice.

**Rule:** never edit a migration that has already run. To change something, add a new file (`002_...sql`).

### Our 5 tables (`001_init.sql`)

```
users ──< projects ──< api_keys
               │
               └──< traces ──< attempts
```
`──<` means "one to many": one user has many projects, one project has many traces.

- **users**: people who sign in with GitHub.
- **projects**: an app you trace, e.g. "Career OS".
- **api_keys**: passwords the SDK uses to send traces. We store only a **hash** (a one-way scrambled version), never the real key.
- **traces**: one row per AI call.
- **attempts**: each model tried inside one call. Two attempts = a fallback happened.

Words you'll see in the SQL:
- `PRIMARY KEY`: the unique ID of each row.
- `REFERENCES projects(id)`: this column must match a real project (a **foreign key**).
- `ON DELETE CASCADE`: delete a project, and its traces are deleted too.
- `CHECK (...)`: a rule the database enforces, e.g. status must be `success`, `error` or `fallback`.
- `INDEX`: like a book's index, it makes searching by those columns fast.
- `jsonb`: a column that stores JSON (we use it for prompts and responses).

---

## Part 5 - How we write SQL: the "mixed" approach

We use **two kinds** of SQL, both written by us, both stored in the project.

### Kind 1: plain queries, for simple saves and reads
They live in `api/src/models/<table>.js`, one file per table:
```js
export async function listForUser(userId) {
  return sql`SELECT id, name FROM projects WHERE owner_id = ${userId}`;
}
```

### Kind 2: stored functions (Postgres "SPs"), for heavy dashboard numbers
They live in migration files, so they are created in the database by `npm run migrate`:
```sql
CREATE OR REPLACE FUNCTION calls_per_day(p_project_id bigint, p_days int)
RETURNS TABLE (day date, calls bigint, errors bigint) ...
```
And the backend calls them like a table:
```js
const rows = await sql`SELECT * FROM calls_per_day(${projectId}, 7)`;
```

**Why mixed?** Simple queries are easier to read and change in JavaScript. Grouping and counting thousands of rows is faster inside the database, and the logic sits next to the data.

**Postgres vs SQL Server:** SQL Server teams write stored **procedures** (`EXEC`). In Postgres we mostly write **functions** (`SELECT * FROM fn()`), because functions can return rows. They do the same job.

### Why `${userId}` is safe (SQL injection)
The `sql` tag sends the query and the values **separately**: `WHERE owner_id = $1` plus `[42]`. Even if someone types `'; DROP TABLE users; --`, the database treats it as plain text, not SQL. This is a **parameterised query**.

Never build SQL by gluing strings: `` `... WHERE name = '${name}'` `` ❌

---

## Part 6 - Secrets and `.env`

- **Secrets** (database password, API keys) go in `.env` files, never in code.
- `.gitignore` lists files Git must never upload; `.env` is on it.
- `env.example` shows *which* settings exist, with empty values, so others know what to fill in.
- On Vercel, the same settings go in **Project → Settings → Environment Variables**.

---

## Part 7 - Git, GitHub and deploying

### Git and GitHub
- **Git** saves snapshots of your code on your computer. Each snapshot is a **commit**, with a message saying what changed.
- **GitHub** keeps a copy online. Sending commits there is a **push**; getting new ones is a **pull**.
- Everyday loop: `git add .` → `git commit -m "what changed"` → `git push`. To get changes made elsewhere: `git pull`.
- `.gitignore` lists what Git must never save. `.env` is on it, so secrets never reach GitHub.

### Vercel: from GitHub to a live website
1. Vercel watches the GitHub repo. **Every push to `main` starts a new deploy** of both projects.
2. One repo, **two Vercel projects**, each with its own **Root Directory**:
   - `tracewise-api` → `api/` → Express runs as a **serverless function** (it starts when a request comes in, sleeps when idle).
   - `tracewise-web` → `web/` → Next.js builds the pages.
3. Vercel never sees your `.env` file. Settings are added in **Project → Settings → Environment Variables**:

| Project | Setting | Why |
|---|---|---|
| tracewise-api | `DATABASE_URL` (Secret) | So the live API can reach Neon |
| tracewise-api | `WEB_ORIGIN` | Which website may call the API (CORS) |
| tracewise-web | `NEXT_PUBLIC_API_URL` | Where the website finds the API |

4. **A changed setting only applies to the next deploy.** After editing one, redeploy (or push any commit).

### Things we ran into
- **Vercel picked the wrong start file.** It looks for `src/app.js` before `src/index.js`, and needs a **default export** that is the app. Fixed by exporting the ready app from `src/app.js`.
- **The first request after a quiet period is slow** (a "cold start"): the function has to wake up. Later requests are fast.
- **`NEXT_PUBLIC_` settings are baked into the website when it builds**, and anyone can read them in the browser. Never put a secret in a `NEXT_PUBLIC_` setting.

---

## Part 8 - Sign in, sessions, projects and API keys (Phase 1)

### How "Sign in with GitHub" works (OAuth)
OAuth lets people sign in with GitHub without ever giving us their GitHub password.

```
You            Website (/api)        Our API                 GitHub
 │ click button ─▶│ forwards ─────────▶│ make random "state",   │
 │                │                    │ save it in a cookie    │
 │◀───────────────┴─── redirect ───────┘ ──────────────────────▶│ "Allow Tracewise?"
 │ click Allow ────────────────────────────────────────────────▶│
 │◀── redirect to /api/auth/github/callback?code=…&state=… ─────┘
 │ ──────────────▶│ forwards ─────────▶│ 1. state matches cookie?
 │                │                    │ 2. swap code → token (uses the client SECRET, server-to-server)
 │                │                    │ 3. read your GitHub profile once, save/update you in `users`
 │                │                    │ 4. start a session, set the `tw_session` cookie
 │◀───────────────┴─── redirect to /app┘
```

- **Client ID**: public, identifies our app to GitHub.
- **Client secret**: private, proves the request comes from our server. It lives only in `.env` / Vercel, never in the browser.
- **`code`**: one-time, short-lived. Useless without the secret.
- **`state`**: a random value we set before leaving and check on return. It stops another site from starting a fake sign-in for you.
- We **don't store** the GitHub token. We use it once to read your profile, then forget it.

Files: `api/src/routes/auth.js`, `api/src/services/github.js`.

### Sessions: how the API remembers you
1. After sign-in we create a long random token (`randomToken()` in `api/src/lib/crypto.js`).
2. The browser gets it in a cookie called `tw_session`.
3. The `sessions` table stores only its **SHA-256 hash** plus an expiry date (30 days).
4. On every request, `loadUser` (in `api/src/middleware/auth.js`) hashes the cookie's token and looks it up → `req.user`.
5. Sign out = delete that row. Even if someone had copied the cookie, it stops working.

**Cookie settings and why:**

| Setting | Meaning |
|---|---|
| `HttpOnly` | Page JavaScript can't read it, so injected scripts can't steal it |
| `Secure` (live only) | Only sent over HTTPS |
| `SameSite=Lax` | Not sent on requests other websites start in the background |
| `Path=/`, `Max-Age` 30 days | Sent to the whole site, expires after 30 days |

### Why the website forwards `/api/...` (rewrites)
The website (`tracewise-web.vercel.app`) and API (`tracewise-api-ten.vercel.app`) are **different sites**. Browsers block cookies between different sites ("third-party cookies").

So in `web/next.config.mjs` the website forwards every `/api/...` request to the API. The browser only talks to the website, and the cookie belongs to the website. This is a **reverse proxy**.

### CSRF: blocking changes from other websites
**CSRF** = a bad website tricks your browser into sending a request to ours, with your cookie attached.

Our defence (`sameOrigin` in `api/src/middleware/auth.js`): every change (`POST`, `PATCH`, `DELETE`) must carry an `Origin` header that matches our website. Browsers always send `Origin` on these requests and websites can't fake it. `SameSite=Lax` cookies add a second layer.

### Projects: only ever *your* rows
Every SQL query includes `owner_id = ${userId}`. Asking for someone else's project returns **404**, not 403, so we don't even confirm it exists.

Free plan limits live in `api/src/config.js`: 3 projects per user, 10 active keys per project.

### API keys: shown once, stored hashed
- Format: `tw_live_` + 43 random characters.
- We store `sha256(key)` and the last 4 characters (to show `tw_live_••••abcd`).
- The full key is returned **once**, with `Cache-Control: no-store`, so nothing keeps a copy.
- **Revoke** sets `revoked_at`; the row stays for history, and the key stops working.
- In Phase 2 the SDK sends the key, and `findProjectByKey()` hashes it and finds the project.

### Input validation (zod)
`api/src/lib/schemas.js` describes valid input, e.g. a project name is text, trimmed, 1 to 60 characters. `validate()` turns bad input into a clear `400` error before any SQL runs.

### Our first stored function
`002_sessions.sql` creates `delete_expired_sessions()`. It deletes old sessions and returns how many it removed:
```sql
SELECT delete_expired_sessions();
```

### Tests with a real Postgres in memory
`api/test/phase1.test.js` runs the migrations on **PGlite**, a real PostgreSQL that lives in memory, then calls the routes. 18 tests prove things like: no cookie → 401, another site → 403, 4th project → 409, keys never stored in plain text, a revoked key stops working, someone else's project → 404.

### API routes so far

| Method + path | Does |
|---|---|
| `GET /auth/github` | Start sign-in |
| `GET /auth/github/callback` | Finish sign-in |
| `POST /auth/logout` | Sign out |
| `GET /v1/me` | Who am I? |
| `GET/POST /v1/projects` | List / create projects |
| `PATCH/DELETE /v1/projects/:id` | Rename / delete |
| `GET/POST /v1/projects/:id/keys` | List / create keys |
| `DELETE /v1/projects/:id/keys/:keyId` | Revoke a key |

From the browser, all of these start with `/api` (e.g. `/api/v1/projects`).

---

## Part 9 - Traces: sending, storing and showing them (Phases 2 + 3)

### The journey of one trace

```
Your app (Career OS)                 Tracewise API                     Neon database
────────────────────                 ─────────────                     ─────────────
tw.trace("roadmap_draft", ...)
  span.attempt("gemini-3.8")  ✗ 429
  span.attempt("gemini-3.7")  ✓
→ trace goes into a queue
  (every 2 s or 50 traces) ──POST /v1/ingest/traces──►  check API key (hash)
                              Authorization: Bearer      check monthly limit
                              tw_live_…                  validate with zod
                                                         ONE SQL statement ──► traces + attempts rows
                              ◄── 202 {accepted: 1} ──
```

Then the website reads it back: `GET /v1/projects/1/traces` (the list) and `GET /v1/projects/1/traces/<id>` (one trace with its attempts).

### The SDK (`packages/sdk`)

- **`trace(name, fn)`** times your whole function and records what it returned or threw.
- **`span.attempt(model, call)`** wraps *one* model call. If it fails, the failure is saved (429 → `rate_limit`, 5xx → `server_error`, timeout…) and the error is thrown again, so your own fallback loop still works.
- **Status is worked out for you:** it threw → `error`; a model failed but a later one answered → `fallback`; otherwise `success`.
- **Queue + batches:** traces wait in memory and go out together, so your user never waits for Tracewise.
- **Never breaks your app:** network error, 429 or 5xx → retry twice (0.5 s, then 1 s), then give up quietly. 400/401 → give up at once (retrying won't fix a bad key).
- **Redaction:** before anything leaves your app, emails → `[email]`, phone numbers → `[phone]`, API keys → `[secret]`. Dates like 2026-12-23 are left alone (a test caught that).
- **Serverless:** Vercel can freeze your function right after it responds, so call `await tw.flush()` before returning.

### Ingest: saving 100 traces in one statement

Sending 100 traces with one `INSERT` each would be 100+ trips to the database. Instead `models/traces.js` sends one statement:

1. The whole batch goes in as one JSON parameter (still parameterised, so no SQL injection).
2. `jsonb_to_recordset` turns that JSON into rows Postgres can read like a table.
3. `INSERT … ON CONFLICT (id) DO NOTHING RETURNING id` saves the traces. A trace id we already have is skipped, so if the SDK retries after a timeout, nothing is stored twice (**idempotent**).
4. A second `INSERT` in the same statement (a **data-modifying CTE**, `WITH … AS (INSERT …)`) saves the attempts - but only for traces that were really inserted.

### Keyset pagination ("Load more")

Page 1 asks for the newest 50. The API also returns a **cursor**: the time and id of the 50th trace, e.g. `2026-12-23T10:00:00Z|95590248-…`. "Load more" sends it back as `?before=…`, and the query says *"give me traces older than this one"*:

```sql
WHERE project_id = $1
  AND (started_at, id) < ($2, $3)   -- strictly before the cursor
ORDER BY started_at DESC, id DESC
LIMIT 51                            -- one extra tells us if there's another page
```

The `id` breaks ties when two traces start at the same millisecond, so nothing is skipped or repeated - a test checks exactly that.

### The website pieces

| File | What it is |
|---|---|
| `components/ui/*` | shadcn/ui building blocks: Button, Card, Input, Badge, Table, Tabs, AlertDialog, Skeleton |
| `lib/utils.js` | `cn()` merges Tailwind classes; small formatters for dates, ms and numbers |
| `app/app/projects/[id]/layout.js` | Frame shared by every project page (header, breadcrumb, tabs) - `ProjectShell` loads the project once |
| `TracesScreen.js` | The list: filters, search (waits 300 ms after you stop typing), table, Load more, demo button |
| `TraceDetailScreen.js` | One trace: stats, the timeline (red = time lost on failed models), prompt/response tabs |
| `ConfirmButton.js` | "Are you sure?" dialog for revoke and delete |

### New API routes

| Method + path | Does |
|---|---|
| `POST /v1/ingest/traces` | Your app sends traces (API key, not cookie) |
| `GET /v1/projects/:id` | One project |
| `GET /v1/projects/:id/traces` | List (`status`, `q`, `before`, `limit`) |
| `GET /v1/projects/:id/traces/:traceId` | One trace with attempts |
| `POST /v1/projects/:id/demo-traces` | Add 24 demo traces (until the project has 200) |

---

## Part 10 - The Overview dashboard and stored functions (Phase 4)

### Why stored functions here?

Phase 1-3 queries fetch a few rows ("this project", "50 traces"). The dashboard is different: it must **read every trace in the last 7 days and boil them down** to a few numbers. Doing that in JavaScript means sending thousands of rows over the network first. A stored function does the counting inside Postgres, right next to the data, and sends back only the answer.

They live in `api/db/migrations/003_overview.sql`, so `npm run migrate` creates them - the same way it creates tables.

### The five functions - one question each

| Function | Question | Answer (one row per…) |
|---|---|---|
| `overview_summary(project, from, to)` | How many calls, failures, how fast, how many tokens? | one row |
| `overview_timeline(project, from, to, 'day', 'Asia/Kolkata')` | How did calls change over time? | hour or day |
| `overview_models(project, from, to)` | Which models answered? | model |
| `overview_failures(project, from, to)` | Which models failed, and why? | model + reason |
| `overview_endpoints(project, from, to)` | Which features of my app make the most calls? | trace name |

You can try any of them in the Neon SQL editor:

```sql
SELECT * FROM overview_summary(1, now() - interval '7 days', now());
```

### SQL words you'll see in them

| Piece | Means |
|---|---|
| `count(*) FILTER (WHERE status = 'error')` | Count only the rows that match - several counts in one pass |
| `percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)` | **p95**: 95% of calls were faster than this. Better than the average, which hides slow outliers |
| `coalesce(x, 0)` | Use 0 when there are no rows (instead of NULL) |
| `GROUP BY final_model` | One result row per model |
| `generate_series(start, end, '1 day')` | Makes a row for every day, so quiet days show 0 on the chart instead of vanishing |
| `started_at AT TIME ZONE 'Asia/Kolkata'` | Turns the stored UTC time into Indian time, so "a day" starts at your midnight |
| `LANGUAGE sql STABLE` | Plain SQL function that only reads (never changes data) |

### What the API adds on top (`api/src/services/overview.js`)

1. Works out the period: "7d" → from 7 days ago until now, **and** the 7 days before that.
2. Runs all the functions at the same time with `Promise.all`.
3. Compares now with before: `change = (now − before) / before` → "+150%".
4. Adds an estimated cost per model using `lib/pricing.js` (dollars per 1 million tokens).
5. Returns one JSON object that the page draws.

### The page (`web/src/components/OverviewScreen.js`)

| Box | Built from |
|---|---|
| Reliability (calls, success, p95, tokens, fallbacks, health marks) | `summary` + last 24 `timeline` rows |
| Calls over time (orange chart, hover to inspect) | `timeline`, drawn as SVG in `overview/charts.js` |
| Endpoints strip (click one → Traces searched for it) | `endpoints` |
| Share of calls by model | `models` |
| Cost estimate | `models[].costUsd` |
| Insights (plain sentences) | worked out in the browser from `failures` and `summary` |
| Why models failed (ring) | `failures` grouped by reason |
| Recent traces | the 6 newest traces |

The chart is plain SVG, with no chart library: each point is `x = position in time`, `y = calls`, joined by a smooth curve.

---

## Part 11 - Teams, roles, invite links and the audit log (Phase 5)

### Slugs: `/career-os/traces`
A **slug** is a name made safe for an address: lowercase, letters and numbers, dashes between words. `"Career OS!"` → `career-os`. If it's taken, the next one is `career-os-2`. Words the site already uses (`app`, `invite`, `api`…) are skipped. The API accepts either `/v1/projects/1` or `/v1/projects/career-os`.

### Three new tables

| Table | One row means |
|---|---|
| `project_members` | "this person is in this project with this role" |
| `invites` | "an invite link for this project, for this role" (only the hash of the link's secret) |
| `join_requests` | "this person opened that link and asks to join": waiting, approved or declined |
| `audit_log` | "this person did this thing, at this time" |

### Roles, checked on every request
`myProject(req, "member")` in `routes/projects.js` does it in one place:
1. Find the project **through `project_members`**. Not a member → **404**, so outsiders can't even tell it exists.
2. Compare your role with what the action needs: viewer (1) < member (2) < owner (3). Too low → **403** with a clear message.

The website hides buttons you can't use (`can(project, "member")`), but the API checks again. Never trust the browser alone.

### How an invite link works
1. The owner clicks **Create invite link** → the API makes `twinv_<random>`, stores only its SHA-256 hash, and returns the link once. It works until the owner cancels it.
2. The teammate opens `/invite/twinv_…`. If not signed in, they sign in with GitHub and come back to the same page (`?next=` → the `tw_next` cookie). Only addresses on our own site are allowed there, so the link can't send people elsewhere.
3. **Ask to join** adds a row to `join_requests` (status `waiting`) and emails the owner. The person still isn't a member, so every project address answers 404 to them. A link that reaches a stranger gives them nothing.
4. The owner sees who is asking (name and email) on the Team page. **Approve** runs one SQL statement that marks the request approved *and* adds the member, so nobody is ever half in. **Decline** closes it, and that link won't work for that person again.

### The audit log
Every route that changes something adds a row: `key.created`, `key.revoked`, `member.joined`, `member.role_changed`, `invite.created`… The Activity page turns each one into a sentence like "Ravi revoked API key Production".

---

## Part 12 - Alerts and budgets (Phase 6)

### A rule, in plain words
"Tell me when the **error rate** over the **last 1 hour** goes **above 5%**, but only if there were **at least 10 calls**." That's one row in `alert_rules`: `metric`, `window_minutes`, `threshold`, `min_calls`.

### When rules are checked
| Trigger | Why |
|---|---|
| Your app sends traces (`POST /v1/ingest/traces`) | New data → check right away |
| **Check now** on the Alerts page | When you want to see it immediately |
| Vercel's scheduler, daily at 9:00 IST (`GET /cron/alerts`) | Quiet days, budgets, recoveries |

### "At most once a minute": `claim_due_alert_rules()`
If 50 batches arrive in one minute, we don't want 50 checks. The stored function does one `UPDATE … WHERE last_checked_at < now() - interval '1 minute' RETURNING *`: it **claims** the due rules and stamps them in a single step. Two requests at the same moment can't both claim the same rule, so nobody gets a message twice.

### One message when it breaks, one when it's fixed
Each rule remembers `status` = `ok` or `firing`:
```
was ok,     now above limit → "firing"  + 🔴 message
was firing, still above     → stay quiet
was firing, now below       → "ok"      + 🟢 "Resolved" message
```
Each message is saved in `alert_events` with whether the webhook accepted it.

### Budget
Each check adds up this month's estimated cost. At 80% → 🟠 warning; at 100% → 🔴 warning. `budget_level` (0 → 80 → 100) records what was already sent, so each goes out once a month, and a new month starts again from 0.

### Webhooks (where messages go)
A webhook is a secret address that posts into a Slack or Discord channel. Tracewise only accepts real Slack/Discord addresses (otherwise our server could be tricked into calling private addresses - an attack called **SSRF**), refuses redirects, gives up after 5 seconds, and only ever shows the address masked: `hooks.slack.com/…/x7Qa`.

---

## Part 13 - Users, sessions, filters and CSV export (Phase 7)

### Whose users?
Not Tracewise members - the people using **your app**. Career OS tells Tracewise who made each call with `span.setUser("usr_170")`, stored as `user_ref`. Send an id, never an email.

### `project_users()` - one row per user
A `GROUP BY user_ref` with counts, `FILTER (WHERE …)` for errors and fallbacks, p95, first and last seen. It also returns each user's tokens **per model** as JSON, because each model has a different price; the API multiplies them by `lib/pricing.js`.

### `user_sessions()` - window functions
A session is a burst of use. The trick, step by step, for one user's calls sorted by time:

| Call at | Gap since previous | `is_start` | Running sum = session |
|---|---|---|---|
| 10:00 | - | 1 | 1 |
| 10:05 | 5 min | 0 | 1 |
| 10:10 | 5 min | 0 | 1 |
| 12:10 | 2 h (> 30 min) | 1 | 2 |
| 12:15 | 5 min | 0 | 2 |

- `lag(started_at) OVER w` looks at the **previous row**, without a join.
- `sum(is_start) OVER (ORDER BY started_at)` is a **running total**, which numbers the sessions.
- Then `GROUP BY` the session number gives start, end, calls and errors for each session.

### `filtered_traces()` - filters written once
The list, the counts on the tabs and the CSV export all call `filtered_traces(project, '{"user":"usr_1","minMs":3000}')`. Each filter is `(f->>'key' IS NULL OR column = f->>'key')`: a missing key means "don't filter on this". Postgres copies (inlines) this small function into the query that calls it, so indexes still work.

### Filters in the address
`/career-os/traces?user=usr_1&minMs=3000` opens the list already filtered, so you can bookmark it or send it to a teammate. The Users page links into Traces this way.

### CSV export
`GET /v1/projects/career-os/exports/traces.csv?…same filters…`
- It's a plain link, so the browser downloads it with your sign-in cookie.
- It reads 100 rows at a time with the same cursor as "Load more" and writes them straight out (up to 10,000), so it never holds everything in memory.
- Values with commas or quotes are wrapped in `"…"`. Values starting with `=`, `+`, `-` or `@` get a `'` in front, so Excel shows them as text instead of running them as formulas (**CSV injection**).
- The file starts with an invisible "BOM" character so Excel reads ₹ and Hindi correctly.

---

## Part 14 - Open to everyone: Google sign-in, docs and onboarding (Phase 8)

### Who can use Tracewise?
Anyone. Signing in (GitHub or Google) is only how a person gets into the **dashboard**. Their app connects with an **API key**, so where the app's code lives (GitHub, Bitbucket, a laptop) never matters.

### Sign in with Google, step by step
```
Browser            Tracewise API                         Google
  │ click "Continue with Google"
  │──────────────► /auth/google
  │                 make state + verifier (cookies)
  │◄── redirect ─── to accounts.google.com?…&code_challenge=sha256(verifier)
  │─────────────────────────────────────────────────────► "Choose an account"
  │◄──────────────────────────── redirect with ?code=…&state=…
  │──────────────► /auth/google/callback
  │                 state matches cookie? ✔
  │                 POST code + verifier ─────────────────► token
  │                 GET /userinfo ────────────────────────► { sub, email, email_verified, name }
  │                 find or create the user, start a session
  │◄── redirect ─── back to /app (or the invite you were opening)
```
- **state** stops other sites from starting a sign-in for you (the same as GitHub).
- **PKCE verifier**: only its hash goes to Google at first; the real one only at the swap. A stolen `code` is useless without it.

### One person, two ways in
`users` now has `github_id` **and** `google_id` (either can be empty, not both). When someone signs in with a provider we haven't seen:
1. Seen this provider id before? → that user.
2. Its email is **verified** and matches an existing user? → add this provider to that user.
3. Otherwise → a new user.

Step 2 checks "verified" on purpose: an unverified email could be anyone's.

### Getting started guide
An empty project shows three steps: **create a key** (right there, shown once), **copy the code** (JavaScript or plain HTTP for any language), and **wait for the first trace**, which checks every 4 seconds and opens the dashboard by itself when it arrives.

## Part 15 - Prompts: versions, the Lab and evals (Phase 9)

### Three questions, three pages
| Page | Question it answers | Where the data comes from |
|---|---|---|
| **Versions** | "Is my new prompt better in real use?" | Your app's traces, grouped by `prompt_version` |
| **Lab** | "Which model should I use, and can this prompt be shorter?" | Live calls to Gemini, made by the Tracewise server |
| **Evals** | "Did my change break anything?" | Saved test inputs + pass rules, run on demand |

### How the Lab decides
```
your prompt ─► count tokens on each model (Google's free countTokens)
            └► helper model: "what kind of job is this? write it shorter" ─► count again
   test on? ─► run original + shorter on every model (6 calls for 3 models)
            └► grader scores every answer 1-10, answers shuffled as A, B, C…
            └► pick = cheapest answer within 1 point of the best score
```
- **Why count with Google?** Each model splits text into tokens its own way. Guessing (≈ 4 characters per token) is shown while you type; the real number comes from Google.
- **Why answer tokens matter more:** most models charge several times more for output than input. "Answer in under 80 words" saves more than trimming your prompt.
- **Why blind?** A grader that knows a big model wrote something may score it higher. Shuffled letters remove that.
- **Why against the original?** If the shorter prompt dropped something important, its answer scores lower, and the Lab won't recommend it.

### Evals in one picture
```
template  "Plan 4 weeks to learn {{input}}. Reply as JSON."
inputs    SQL · Docker · system design
models    3.5 Flash-Lite · 3.8 Flash
rules     valid JSON · has "week" · ≤ 200 words · judge: practical steps
──────────────────────────────────────────────────────────────
answers   versions × inputs × models  (2 × 3 × 2 = 12)
each      passes only if it passes EVERY rule
board     "v2 on 3.5 Flash-Lite: 3/3, $0.08 per 1,000 calls" ← winner
```

### Retention
Each project picks 7, 30 or 90 days. Every night `/cron/daily` checks alerts, then calls `delete_expired_traces()` (up to 20,000 at a time) and `delete_expired_history()` (old Lab and eval runs). Keeping less data is safer for your users and keeps the free database small.

### New words
| Word | Meaning |
|---|---|
| **Eval** | A saved test for a prompt: inputs + rules, run again after every change |
| **LLM-as-judge** | Using a model to grade other models' answers against a rule |
| **Token count** | How many pieces a model splits text into; what you pay for |
| **Retention** | How long data is kept before it's deleted |

---

## Glossary

| Word | Meaning |
|---|---|
| **Route** | An address the backend answers, e.g. `GET /health` |
| **Middleware** | A layer every request passes through (security, CORS, errors) |
| **CORS** | Browser rule: a website may call another address only if that address allows it |
| **Port** | Which "door" on a computer a server listens on (API 4000, web 3000) |
| **Migration** | A numbered SQL file that changes the database's structure |
| **Transaction** | A group of SQL steps that all succeed or are all undone |
| **Hash** | A one-way scramble; you can check a key against it but can't get the key back |
| **Environment variable** | A setting given to the app from outside the code (`DATABASE_URL`) |
| **Deploy** | Put the app on a public server so others can use it |
| **Serverless function** | Code the host runs only when a request arrives; no server to keep running |
| **SDK** | A small library other apps install to talk to your service |
| **Batch** | Many items sent in one request instead of one request each |
| **Idempotent** | Doing it twice has the same result as doing it once |
| **Cursor** | A bookmark ("after this row") used to fetch the next page |
| **Redaction** | Masking private data before it is stored or sent |
| **Skeleton** | A grey shimmering placeholder shown while data loads |
| **Stored function** | A named SQL query saved inside the database, called like `SELECT * FROM overview_summary(...)` |
| **p95** | The time 95% of calls were faster than - shows the slow tail the average hides |
| **Slug** | A name made safe for an address: "Career OS" → `career-os` |
| **Role** | What someone may do in a project: owner, member or viewer |
| **Audit log** | A permanent list of who changed what, and when |
| **Webhook** | A secret address that posts a message into a chat channel when called |
| **SSRF** | Tricking a server into making requests to addresses it shouldn't reach |
| **Cron** | A job that runs on a schedule, like "every day at 9:00" |
| **Session** | One user's calls with no break longer than 30 minutes |
| **Window function** | SQL that looks at nearby rows (`lag`, running `sum`) without grouping them away |
| **CSV injection** | A spreadsheet cell like `=…` running as a formula when opened |
| **PKCE** | A one-time secret that makes a stolen sign-in code useless |
| **Account linking** | Letting one person sign in with GitHub or Google and land in the same account |
| **Aggregation** | Turning many rows into a few numbers (count, sum, average) |
| **Cold start** | The extra wait when a sleeping function has to start up |
| **OAuth** | A way to sign in with another service (GitHub) without sharing your password with us |
| **Session** | The server remembering you between requests, via a cookie |
| **CSRF** | A trick where another site makes your browser send a request with your cookie |
| **Reverse proxy / rewrite** | Forwarding a request from one address to another behind the scenes |
| **Commit / push / pull** | Save a snapshot / send it to GitHub / get new snapshots from GitHub |

## Part 16 - Ready to show: Python SDK, case study, README (Phase 11)

**Python SDK.** It does the same job as the JavaScript one. `with tw.trace("name") as span:` starts a record, `span.attempt(model, fn)` wraps each model you try, and a background thread sends the records in batches, so your code never waits. It uses only Python's standard library, so installing it pulls in nothing else.

**A flaky test we fixed.** One test queued 130 traces and expected them in two requests (100 + 30). Sometimes the background thread woke up at 50 queued traces and sent some early, so the test got 56 + 74 instead. Nothing was wrong with the SDK; the test just raced the thread. The fix gives that test a very large `max_batch`, so only `flush()` sends. Lesson: a test that touches threads or timers must control them, or it will fail now and then.

**Case study page.** A recruiter or engineer reads it in a couple of minutes: what problem, how the parts connect, which choices were made and why, and the hard parts (sending from serverless functions, cursor paging, blocking unsafe webhook addresses, CSV formula injection, making sure one alert fires only once).

**README.** The first thing people see on GitHub. It now shows real screenshots, labelled as sample data because they come from a local test run, a diagram GitHub draws from text (mermaid), and step-by-step setup.

**In one line:** Phase 11 didn't add features; it made Tracewise easy to understand, try and trust.

## Part 17 - The admin page (Phase 12)

**What it is.** A page at `/app/admin` that shows the person running Tracewise how it's used: how many people signed up (and when), who came back this week, GitHub vs Google sign-ins, and how many projects and traces each account has.

**Who can open it.** Only user ids listed in `ADMIN_USER_IDS`. We use the internal id (a number like `1`), not a username or email, because nobody can pick or copy someone else's id. Anyone else gets "404 not found", so the page doesn't even admit it exists.

**"Last seen".** A new column, `users.last_seen_at`. When you use the site, the server writes the time, but at most every 10 minutes, and the server also remembers for a minute that it already asked. So a busy dashboard doesn't write to the database on every click.

**Safe to deploy before the migration.** If the column doesn't exist yet, the "last seen" write fails quietly and the page carries on. A new feature should never break sign-in.

**Privacy.** The admin sees accounts and counts, never anyone's traces, prompts or answers. A test checks that a secret prompt never appears in the admin data, and the privacy page now says what the admin can see.

**In one line:** you can now see who uses Tracewise without being able to see what they send it.
