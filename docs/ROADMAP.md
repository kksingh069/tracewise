# Roadmap

| Phase | What | Status |
|---|---|---|
| 0 | Repo, backend + frontend skeletons, database tables, deploy | In progress |
| 1 | GitHub sign-in, projects, API keys | Next |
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
- [ ] Add `DATABASE_URL`, run `npm run migrate`
- [ ] Push to GitHub
- [ ] Deploy `api/` and `web/` to Vercel
