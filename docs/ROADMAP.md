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
| 9 | Prompt versions, Prompt Lab, evals, retention cleanup | Done |
| 10 | Connect Career OS, publish the SDK on npm | Done |
| 11 | README polish, case study, Python SDK | Done |
| 12 | Admin page: sign-ups, active people, sign-in methods, usage per account | Done (run migration 009, set `ADMIN_USER_IDS`) |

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

- [x] `POST /v1/ingest/traces`: API-key auth, 1-100 traces per batch, attempts saved in the same statement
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

- [x] Migration 003: five stored functions - `overview_summary`, `overview_timeline`, `overview_models`, `overview_failures`, `overview_endpoints`
- [x] `GET /v1/projects/:id/overview?range=24h|7d|30d&tz=…` - one request for the whole dashboard, with "vs previous period"
- [x] Cost estimate from `api/src/lib/pricing.js` (example rates, easy to edit)
- [x] 9 tests (37 in the API now)
- [x] Overview page from the design: reliability, calls-over-time chart with hover, endpoints, model share, cost, insights, failure ring, recent traces
- [x] Run `npm run migrate` on Neon (adds the functions), then check the live page

## Phase 5 checklist

- [x] Migration 004: project slugs, `project_members` (owner/member/viewer), `invites`, `audit_log`
- [x] Pages at `/career-os`, `/career-os/traces`…; old `/app/projects/1/…` links forward automatically
- [x] Invite links: stored hashed, shown once (first 7 days, now until cancelled)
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
- [x] `CRON_SECRET` in Vercel, so the daily check and clean-up can run

## Phase 7 checklist

- [x] Migration 006: `project_users()`, `user_sessions()` (sessions split by 30-minute gaps), `filtered_traces()` (all filters in one place), index on user_ref
- [x] Users page: calls, errors, fallbacks, p95, tokens, cost per user; search; 24h-90d
- [x] User page: totals, sessions with the features used, latest calls
- [x] Traces filters: model, prompt version, feature, user, tag, speed, dates - kept in the address so views can be shared
- [x] CSV export with the same filters (10,000 rows max, Excel-safe, logged in Activity)
- [x] 6 new tests (62 in the API)
- [x] Run `npm run migrate` on Neon

## Phase 8 checklist - open to everyone

- [x] Migration 007: users can have GitHub, Google or both; linked by verified email
- [x] Sign in with Google (OAuth + PKCE); button appears once it's configured
- [x] Landing page from the design, with honest content
- [x] Public docs at /docs: SDK, HTTP API for any language, alerts, teams, privacy, limits
- [x] Getting-started guide on empty projects: create key → copy code → waits for the first trace
- [x] SDK ready for npm (`tracewise-js`, MIT, 6 kB)
- [x] 7 new tests (69 in the API), including "an unverified Google email can't take over an account"
- [ ] Run `npm run migrate` on Neon
- [ ] Create the Google sign-in app and add `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in Vercel

## Phase 9 checklist - prompts

- [x] Migration 008: `prompt_versions()`, `lab_runs`, `eval_sets`, `eval_runs`, `delete_expired_traces()`, `delete_expired_history()`
- [x] Versions page: each feature's prompt versions with errors, fallbacks, p50/p95, tokens, cost per 1,000 calls, "Best" badge, newest-vs-previous changes
- [x] Prompt Lab: exact token counts (Google's countTokens), a shorter prompt, instant tips while typing
- [x] Lab testing: both prompts on up to 3 models, blind 1-10 scoring, cheapest answer within 1 point of the best is picked
- [x] Evals: 1-2 prompt versions with `{{input}}`, up to 4 inputs, rules (JSON, contains, not contains, word limits, AI judge), scoreboard and every answer
- [x] Retention: 7 / 30 / 90 days in Settings (owner); the daily job (`/cron/daily`) deletes older traces, Lab runs and eval runs
- [x] Daily limits per project (20 Lab runs, 10 eval runs) so the shared key isn't used up
- [x] 11 new tests with a stand-in for Google (80 in the API)
- [ ] Run `npm run migrate` on Neon (006, 007 and 008)
- [x] Add a free `GEMINI_API_KEY` in Vercel → tracewise-api
- [x] Groq (`openai/gpt-oss-120b`) is asked first to shorten and score, Gemini is the backup (88 API tests)
- [ ] Add a free `GROQ_API_KEY` in Vercel → tracewise-api

## Phase 10 checklist: real data from Career OS

- [x] Career OS: `withModel()` records every model tried in Tracewise (fallbacks, tokens, user id, prompt version `planner v1`)
- [x] Traces are sent after the response with Next.js `after()`, so users never wait for them
- [x] No more made-up data: the demo-traces button is gone, and old example traces can be removed
- [x] Create an API key in Tracewise → Career OS → Settings, add it to Career OS in Vercel as `TRACEWISE_API_KEY`
- [x] Publish the SDK: [tracewise-js on npm](https://www.npmjs.com/package/tracewise-js); Career OS now installs it
- [x] First real trace from Career OS (fallback after Google's 503s)

## Phase 11 checklist: ready to show

- [x] Python SDK (`packages/sdk-python`): same features as the JavaScript one, no dependencies, 11 tests
- [x] Case study page at `/case-study`: the problem, the design, six decisions, the hard parts
- [x] README: screenshots (sample data, labelled), architecture diagram, how to add it, how to run it yourself, test counts
- [x] Checked live on desktop and phone
- [x] JavaScript SDK on npm (`tracewise-js`)
- [ ] Optional: Python SDK on PyPI as `tracewise-sdk`

## Phase 12 checklist: admin

- [x] Migration 009: `users.last_seen_at` (written at most every 10 minutes) and `admin_overview()`
- [x] `GET /v1/admin/overview?days=7|30|90`, only for `ADMIN_USER_IDS`; everyone else gets 404
- [x] `/app/admin`: totals, sign-ups chart, GitHub vs Google, searchable list of everyone (cards on phones)
- [x] Never shows anyone's traces, prompts or answers; privacy page says what the admin sees
- [x] Works before the migration runs (last-seen errors are ignored)
- [x] 6 new tests (86 in the API)
- [x] Prompt Lab: retries when Google is busy (503), and helper steps hand over to the next model (87 tests)
- [ ] Run `npm run migrate` on Neon (009)
- [ ] Add `ADMIN_USER_IDS` in Vercel → tracewise-api, then redeploy

## Safer invites, calendar and starter alerts

- [x] Migration 011: `join_requests`. An invite link only asks to join; the owner approves each person
- [x] Emails: "wants to join" to the owner, "you're in" to the person
- [x] Calendar (shadcn, react-day-picker) in the trace filters
- [x] New projects start with 4 alert rules; older ones get an "Add recommended rules" button
- [x] 1 new test (92 in the API)
- [x] Migration 011 added on Neon
- [x] Invite links have no expiry date
- [x] Trace page: prompts are readable, and a missing prompt or answer says why

## Investigator

- [x] Migration 012: `investigations`, `projects.ai_fixes`, cleanup with the traces
- [x] A firing alert writes a report by itself; the email and Slack message say the likely reason
- [x] The report uses SQL and fixed rules only: no AI, no cost, no prompt leaves the database
- [x] "Suggest a fix" (owner allows it, 3 a day): a new prompt, tested against the current one on real calls
- [x] Only a prompt that wins without breaking a working call can be approved; the test is saved as an eval
- [x] Works before the migration runs (alerts carry on, the page says it isn't ready)
- [x] 13 new tests (105 in the API)
- [x] Migration 012 is on Neon

## Live addresses

| App | Address |
|---|---|
| Website | https://tracewise-web.vercel.app |
| API | https://tracewise-api-ten.vercel.app (try `/health`) |
