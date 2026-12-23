# Roadmap

| Phase | What | Status |
|---|---|---|
| 0 | Repo, backend + frontend skeletons, database tables, deploy | Done |
| 1 | GitHub sign-in, projects, API keys | Done |
| 2 | Ingest API + SDK (`trace`, `span.attempt`, batching, redaction) | Done |
| 3 | Traces list + trace detail with fallback timeline | Done |
| 4 | Overview dashboard + cost at paid rates | Done (run migration 003) |
| 5 | Connect Career OS as the first real user | Next |
| 6 | Email alerts; prompt versions + evals | |
| 7 | Landing page, README polish, case study | |

## Phase 0 checklist

- [x] `api/`: Express 5 app, `/health` route, safe error handling, security headers, CORS
- [x] `api/`: SQL migration runner + first migration (5 tables)
- [x] `api/`: tests (`npm test`)
- [x] `web/`: Next.js 16 app with the Tracewise theme and a live status page
- [x] Docs: architecture, database, decisions
- [x] Add `DATABASE_URL`, run `npm run migrate`
- [x] Push to GitHub
- [x] Deploy `api/` and `web/` to Vercel

## Phase 1 checklist

- [x] `sessions` table + `delete_expired_sessions()` function (migration 002)
- [x] GitHub sign-in (OAuth), sign out, `/v1/me`
- [x] Projects: create, list, rename, delete (max 3)
- [x] API keys: create (shown once, hashed), list, revoke (max 10 active)
- [x] CSRF origin check, zod validation, 18 tests on in-memory Postgres
- [x] Website: sign-in button, projects screen, project settings with keys
- [x] GitHub OAuth app (one app, two callback addresses: live + localhost) and settings in Vercel
- [x] Run migration 002 on Neon; sign in on the live site

## Phase 2 checklist

- [x] `POST /v1/ingest/traces`: API-key auth, 1–100 traces per batch, attempts saved in the same statement
- [x] Safe retries (same trace id twice is stored once), 10,000 traces/month limit, prompts over 32,000 characters trimmed
- [x] `packages/sdk` (`tracewise-js`): no dependencies, background batching, retries, never throws, masks emails/phones/keys
- [x] 10 API tests + 9 SDK tests

## Phase 3 checklist

- [x] UI kit: shadcn/ui components (button, card, input, badge, table, tabs, alert dialog, skeleton) + lucide icons
- [x] Project frame: breadcrumb and Traces / Settings tabs
- [x] Traces list: status filter with counts, search, "Load more" (keyset pagination), loading skeletons
- [x] Trace detail: summary, fallback timeline, prompt/response, metadata, raw JSON
- [x] "Add demo traces" button (24 Career OS-style calls); confirm dialogs replace `window.confirm`
- [x] "Connect your app" code on the settings page
- [x] Live check: demo traces, list, filter and detail work on production

## Phase 4 checklist

- [x] Migration 003: five stored functions — `overview_summary`, `overview_timeline`, `overview_models`, `overview_failures`, `overview_endpoints`
- [x] `GET /v1/projects/:id/overview?range=24h|7d|30d&tz=…` — one request for the whole dashboard, with "vs previous period"
- [x] Cost estimate from `api/src/lib/pricing.js` (example rates, easy to edit)
- [x] 9 tests (37 in the API now)
- [x] Overview page from the design: reliability, calls-over-time chart with hover, endpoints, model share, cost, insights, failure ring, recent traces
- [ ] Run `npm run migrate` on Neon (adds the functions), then check the live page

## Live addresses

| App | Address |
|---|---|
| Website | https://tracewise-web.vercel.app |
| API | https://tracewise-api-ten.vercel.app (try `/health`) |
