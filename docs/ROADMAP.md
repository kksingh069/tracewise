# Roadmap

| Phase | What | Status |
|---|---|---|
| 0 | Repo, backend + frontend skeletons, database tables, deploy | Done |
| 1 | GitHub sign-in, projects, API keys | In progress |
| 2 | Ingest API + SDK (`trace`, `span.attempt`, batching, redaction) | |
| 3 | Traces list + trace detail with fallback timeline | |
| 4 | Overview dashboard + cost at paid rates | |
| 5 | Connect Career OS as the first real user | |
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
- [ ] Run migration 002 on Neon; sign in on the live site

## Live addresses

| App | Address |
|---|---|
| Website | https://tracewise-web.vercel.app |
| API | https://tracewise-api-ten.vercel.app (try `/health`) |
