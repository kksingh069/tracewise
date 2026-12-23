# Database

PostgreSQL on Neon (free plan, AWS Singapore). Schema lives in `api/db/migrations/`. To change it, **add a new numbered file** (`002_...sql`) — never edit one that has already run.

```
users ──< projects ──< api_keys
               │
               └──< traces ──< attempts
```

`──<` = one to many. Deleting a project deletes its keys, traces and attempts (`ON DELETE CASCADE`).

## Tables

### `users`
People who sign in with GitHub. `github_id` is unique, so signing in twice never makes two users.

### `projects`
An app being traced (e.g. "Career OS"). `retention_days` is 7, 30 or 90; a nightly job deletes older traces.

### `api_keys`
Keys the SDK sends. We store **only a SHA-256 hash** (`key_hash`) and the last 4 characters for display. If the database leaks, the keys can't be used. `revoked_at` set = key no longer works.

### `traces`
One row per AI call.

| Column | Meaning |
|---|---|
| `id` | UUID made by the SDK, so retries never create duplicates |
| `name` | What the call does, e.g. `roadmap_draft` |
| `status` | `success`, `error`, or `fallback` (succeeded after another model failed) |
| `final_model` | The model that answered |
| `input`, `output` | Prompt and response as JSON, **already redacted** by the SDK |
| `latency_ms`, `tokens_in`, `tokens_out` | Totals for the whole call |
| `prompt_version` | e.g. `planner v2`, used by Evals |
| `user_ref` | Your app's user id (optional, can be turned off) |
| `tags` | Any extra key/values |

Indexes on `(project_id, started_at DESC)` and `(project_id, status, started_at DESC)` keep "latest traces" and "errors only" fast.

### `attempts`
Each model tried inside a trace, in order (`position` 1, 2, …). One attempt = no fallback. Two or more = the fallback timeline in Trace detail.

## Why plain SQL (no ORM)

See [DECISIONS.md](DECISIONS.md#2-plain-sql-no-orm).
