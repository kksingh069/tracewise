# Tracewise Study Guide

Plain-language notes on how Tracewise works. Each phase adds a section. Read it before interviews.

---

## Part 1 — The big picture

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

## Part 2 — What one request looks like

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

## Part 3 — Every Phase 0 file, explained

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

## Part 4 — Tables and migrations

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

## Part 5 — How we write SQL: the "mixed" approach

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

## Part 6 — Secrets and `.env`

- **Secrets** (database password, API keys) go in `.env` files, never in code.
- `.gitignore` lists files Git must never upload; `.env` is on it.
- `env.example` shows *which* settings exist, with empty values, so others know what to fill in.
- On Vercel, the same settings go in **Project → Settings → Environment Variables**.

---

## Part 7 — Git, GitHub and deploying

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

## Part 8 — Sign in, sessions, projects and API keys (Phase 1)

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
| **Cold start** | The extra wait when a sleeping function has to start up |
| **OAuth** | A way to sign in with another service (GitHub) without sharing your password with us |
| **Session** | The server remembering you between requests, via a cookie |
| **CSRF** | A trick where another site makes your browser send a request with your cookie |
| **Reverse proxy / rewrite** | Forwarding a request from one address to another behind the scenes |
| **Commit / push / pull** | Save a snapshot / send it to GitHub / get new snapshots from GitHub |
