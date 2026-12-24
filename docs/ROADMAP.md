# Roadmap

| Phase | What | Status |
|---|---|---|
| 0 | Repo, backend + frontend skeletons, database tables, deploy | Done |
| 1 | GitHub sign-in, projects, API keys | Done |
| 2 | Ingest API + SDK (`trace`, `span.attempt`, batching, redaction) | Done |
| 3 | Traces list + trace detail with fallback timeline | Done |
| 4 | Overview dashboard + cost at paid rates | Done |
| 5 | Name addresses, teams & roles, audit log | Done |
| 6 | Alerts (Slack/Discord webhook) + budgets | Done |
| 7 | Users & sessions view, search filters, CSV export | Done |
| 8 | Open to everyone: Google sign-in, landing page, docs, getting-started guide, npm-ready SDK | Done (run migration 007, set up Google) |
| 9 | Prompt versions & evals, retention cleanup | Next |
| 10 | Connect Career OS, publish the SDK on npm | |
| 11 | README polish, case study, Python SDK | |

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
- [x] Run `npm run migrate` on Neon (adds the functions), then check the live page

## Phase 5 checklist

- [x] Migration 004: project slugs, `project_members` (owner/member/viewer), `invites`, `audit_log`
- [x] Pages at `/career-os`, `/career-os/traces`…; old `/app/projects/1/…` links forward automatically
- [x] Invite links: single-use, 7 days, stored hashed, shown once
- [x] Roles checked on every API route; buttons hidden when you can't use them
- [x] Team page, Activity page, invite page; sign-in returns you to the invite
- [x] 8 new tests (46 in the API)
- [x] Run `npm run migrate` on Neon, then check the live site

## Phase 6 checklist

- [x] Migration 005: `alert_rules`, `alert_events`, budget + webhook on projects, `claim_due_alert_rules()`
- [x] Rules on error rate, fallback rate, p95, calls or cost over 15 min / 1 h / 24 h, with a minimum number of calls
- [x] Notifies once when a rule starts firing and once when it recovers
- [x] Checked after each ingest (max once a minute per rule), on "Check now", and daily by Vercel's scheduler
- [x] Monthly budget: warnings at 80% and 100%, once each per month
- [x] Slack/Discord webhook (only those addresses allowed), shown masked, test message
- [x] Alerts page, red dot on the bell, alert events in the Activity log
- [x] 10 new tests (56 in the API)
- [x] Run `npm run migrate` on Neon
- [ ] Optional: add `CRON_SECRET` in Vercel for the daily check

## Phase 7 checklist

- [x] Migration 006: `project_users()`, `user_sessions()` (sessions split by 30-minute gaps), `filtered_traces()` (all filters in one place), index on user_ref
- [x] Users page: calls, errors, fallbacks, p95, tokens, cost per user; search; 24h–90d
- [x] User page: totals, sessions with the features used, latest calls
- [x] Traces filters: model, prompt version, feature, user, tag, speed, dates — kept in the address so views can be shared
- [x] CSV export with the same filters (10,000 rows max, Excel-safe, logged in Activity)
- [x] 6 new tests (62 in the API)
- [x] Run `npm run migrate` on Neon

## Phase 8 checklist — open to everyone

- [x] Migration 007: users can have GitHub, Google or both; linked by verified email
- [x] Sign in with Google (OAuth + PKCE); button appears once it's configured
- [x] Landing page from the design, with honest content
- [x] Public docs at /docs: SDK, HTTP API for any language, alerts, teams, privacy, limits
- [x] Getting-started guide on empty projects: create key → copy code → waits for the first trace
- [x] SDK ready for npm (`tracewise-js`, MIT, 6 kB)
- [x] 7 new tests (69 in the API), including "an unverified Google email can't take over an account"
- [ ] Run `npm run migrate` on Neon
- [ ] Create the Google sign-in app and add `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in Vercel

## Live addresses

| App | Address |
|---|---|
| Website | https://tracewise-web.vercel.app |
| API | https://tracewise-api-ten.vercel.app (try `/health`) |
