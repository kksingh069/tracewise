# Decisions

Short records of the important choices: what was decided, and why. Newest at the bottom.

## 1. JavaScript, not TypeScript
**Why:** faster to write and easier to explain line by line in interviews. Input is still validated at every API boundary, which is where most type bugs would come from.

## 2. Plain SQL, no ORM
**Decision:** queries are written by hand with Neon's `sql` tagged template, one model file per table.
**Why:** every query is visible and easy to tune; no ORM to learn or fight. The tagged template sends values as parameters, so it's safe from SQL injection.
**Trade-off:** no auto-generated types or migrations — migrations are hand-written numbered `.sql` files.

## 3. Separate backend and frontend
**Decision:** `api/` (Express) and `web/` (Next.js) are two apps.
**Why:** the SDK talks to the API from other people's servers, so the API must stand alone. It also keeps each app small and shows a clean split between backend and frontend.

## 4. Neon + Vercel, both free
**Why:** Neon's free Postgres and Vercel's free Hobby plan cost nothing and don't sleep. Render's free tier was rejected: it spins down after 15 minutes and takes about a minute to wake.
**Detail:** the API runs in Vercel's Singapore region (`sin1`), the same area as the Neon database.

## 5. API keys are stored hashed
**Why:** if the database leaks, the keys can't be used. The full key is shown once when created.

## 6. Fallbacks are recorded as attempts
**Why:** wrapping only the outer call hides the 429 before the success. Each model tried is wrapped in `span.attempt()`, so the dashboard can show the real timeline. The SDK docs must say this clearly.

## 7. The SDK never hurts the host app
**Decision:** non-blocking, batched sends with a short timeout; on failure, retry a little, then drop.
**Why:** an observability tool must never make the app it watches slower or broken.

## 8. Redaction happens in the SDK
**Why:** emails, phone numbers and secrets are masked before they leave the user's app, so Tracewise never stores them.

## 9. Free plan limits from day one
**Decision:** 10,000 traces a month per project, 3 projects, 30-day retention by default.
**Why:** free hosting has limits too; designing them early avoids promising "free forever".

## 10. Mixed SQL: plain queries + stored functions
**Decision:** simple reads and writes are plain parameterised queries in `api/src/models/`. Heavy dashboard aggregations (calls per day, error rates, p95 latency) are PostgreSQL functions created by migration files.
**Why:** simple queries stay easy to read and change in JavaScript; grouping many rows is faster inside the database, next to the data. Both live in the repo, so the whole database can be rebuilt with `npm run migrate`.

## 11. Keyset pagination for traces
**Decision:** "Load more" asks for traces *before* the last one shown, using its `(started_at, id)` pair as a cursor, instead of `OFFSET`.
**Why:** `OFFSET 5000` makes Postgres read and throw away 5,000 rows, and new traces arriving shift every page so rows repeat or get skipped. A cursor uses the index directly and stays correct while data arrives.

## 12. The SDK never breaks the app it watches
**Decision:** `tracewise-js` queues traces and sends them in the background; if Tracewise is down it retries twice, then drops them silently. Errors from the user's own code are re-thrown unchanged.
**Why:** a monitoring tool that can crash or slow the thing it monitors is worse than no monitoring.

## 13. shadcn/ui written into the repo
**Decision:** UI components follow shadcn/ui (Radix underneath, Tailwind classes, `cva` variants) and live in `web/src/components/ui/` as our own files. Icons come from `lucide-react`.
**Why:** we own the code and can theme it to the Tracewise look; Radix handles keyboard and screen-reader behaviour for dialogs and tabs.

## 14. One request for the whole dashboard
**Decision:** `GET /overview` returns every number on the page; inside, the API runs the stored functions at the same time (`Promise.all`).
**Why:** the page appears in one go instead of seven boxes loading one by one, and each SQL function stays small and answers one question.

## 15. Prices live in code, not the database
**Decision:** model prices are a list in `api/src/lib/prices.js`, refreshed with `npm run prices` from LiteLLM's open price list; the cost on the dashboard is labelled an estimate.
**Why:** prices change often and differ by provider. Free tiers cost $0, so the useful number is "what this would cost on a paid plan". Unknown models show "no price" instead of a fake $0.

## 16. Project names in addresses (slugs)
**Decision:** pages live at `/career-os/traces`. The slug is made from the name once and never changes on rename; the API accepts the number or the slug.
**Why:** readable, shareable links like real products. Keeping it fixed means links people saved keep working.

## 17. Roles per project, not companies
**Decision:** each project has members with one role: owner, member or viewer. No separate "organisation" layer yet.
**Why:** covers the real need (share a project with a teammate, give read-only access) with one small table. An organisation layer can be added later if needed.

## 18. Invite links instead of emails
**Decision:** owners create a link and send it themselves. It has no expiry date and works until the owner cancels it.
**Why:** no email service, account or API key needed, and it works over WhatsApp, Slack or email alike. The link's secret is hashed like API keys. No expiry is safe because a link only lets someone *ask*: the owner approves each person.

## 19. Alerts are checked when traces arrive
**Decision:** after each ingest the API checks that project's rules (at most once a minute per rule), plus "Check now" and one daily scheduled check.
**Why:** Vercel's free plan runs scheduled jobs only once a day. Checking on new data costs nothing extra and reacts within a minute. A quiet app gets no new data, so the daily check covers budgets and recoveries.

## 20. Notify on change, not on every check
**Decision:** each rule stores `ok` or `firing`; a message goes out only when that changes.
**Why:** a rule that stays broken for an hour should send one message, not sixty.

## 21. Only Slack and Discord webhooks
**Decision:** the webhook address must be `https://hooks.slack.com/…` or `https://discord.com/api/webhooks/…`, and redirects are refused.
**Why:** otherwise anyone with owner access could make our server send requests to any address, including private ones (SSRF). (Email was added later, see 34.)

## 22. Sessions are worked out, not sent
**Decision:** a session = one user's calls with no gap longer than 30 minutes, worked out in SQL with window functions.
**Why:** apps don't need to send anything extra, and old data gets sessions too. 30 minutes is the usual rule analytics tools use.

## 23. One filter function for the list, the counts and the export
**Decision:** every trace filter lives in `filtered_traces(project, filters jsonb)`; the list, the tab counts and the CSV export all read from it.
**Why:** the export can never disagree with what the screen shows, and a new filter is added in one place.

## 24. CSV is written as it's read
**Decision:** the export reads 100 rows at a time and writes each batch straight out, up to 10,000 rows. Cells starting with `= + - @` get a `'` in front.
**Why:** memory stays small on a serverless function, and a trace containing `=HYPERLINK(...)` can't run as a formula when someone opens the file in Excel ("CSV injection").

## 25. Google sign-in, linked by verified email
**Decision:** Google joins GitHub as a way in. If a Google or GitHub account's **verified** email matches an existing user, it's added to that account instead of making a second one.
**Why:** many people don't have GitHub. Linking only on verified emails stops someone from typing your email into a provider and getting your projects.

## 26. PKCE for Google
**Decision:** the Google sign-in uses PKCE: a random secret stays in our cookie, Google only sees its hash until the code swap.
**Why:** even if the one-time code were intercepted on the way back, it can't be used without that secret. It's Google's recommended setting.

## 27. The landing page says only what's true
**Decision:** features that aren't built yet (evals) aren't on the landing page; the product picture is labelled "Example dashboard".
**Why:** it's a portfolio piece read by recruiters — every claim should hold up when they click around.

## 28. The Lab tests models instead of guessing
**Decision:** "which model is best" is answered by running the prompt and scoring the answers, not by rules alone. Without testing, the suggestion is clearly labelled "not tested yet".
**Why:** nothing can know which model answers a prompt best without trying it. Rules (simple job → cheap model) are a starting guess; real answers are evidence.

## 29. Blind scoring, judged against the original prompt
**Decision:** the grader sees answers as A, B, C… in a random order, and always scores against the user's *original* request.
**Why:** a grader that knows which model wrote an answer can favour the big one. Scoring against the original means a shorter prompt that lost meaning scores lower, so it isn't recommended.

## 30. The cheapest good answer wins
**Decision:** the pick is the cheapest answer scoring within 1 point of the best; the top score wins only when it's clearly ahead.
**Why:** a 9/10 that costs 10× more than an 8/10 is rarely worth it. One point is about the grader's own noise.

## 31. Costs shown per 1,000 calls
**Decision:** the Prompts pages show "$0.47 per 1,000 calls", not "$0.00047".
**Why:** one call costs a tiny fraction of a cent; nobody can compare numbers with five zeros. Per 1,000 calls is how teams think about running a feature.

## 32. Evals store their results as JSON
**Decision:** each eval run keeps its summary and every answer in two jsonb columns instead of a table row per answer.
**Why:** a run is read and shown as one thing and never queried answer-by-answer. One row per run keeps the SQL simple; the answers are still in Postgres.

## 33. Retention deletes in batches
**Decision:** the nightly job deletes at most 20,000 expired traces per run.
**Why:** one huge DELETE could run past the serverless time limit. Anything left over goes the next night.

## 34. Alert emails go only to the project owner
**Decision:** alerts can also be emailed, from our own Gmail address, to the email the owner signed in with. There is no box to type another address.
**Why:** a free address box would let anyone use our server to send mail to strangers. Gmail with an app password is free, up to about 500 emails a day. If Gmail fails, the check carries on and the alert still shows on the page.

## 35. Emails are blocks, not HTML
**Decision:** `lib/emails.js` lists every email as plain blocks (paragraph, facts, steps). `lib/mailLayout.js` turns them into HTML and text, and escapes everything in one place.
**Why:** project names and alert names are typed by people. With one escaping spot, no template can forget it. Sending happens after the page has opened (`waitUntil`), so a slow mailbox never slows a sign-in.

## 36. Emails are dark by default
**Decision:** every email uses the app's dark colours, with a light version for mail apps that support it. A short picture with the logo and a trace or chart sits on top. The headline is real text in the reader's own device font.
**Why:** Gmail doesn't tell an email which theme the reader uses, so an email can't switch there. Dark matches the app. Mail apps can't load our font. We first drew the headline inside a tall picture, but that pushed the message down and made everything look too spaced out.

## 37. The Investigator's report uses rules, not AI
**Decision:** `services/verdict.js` decides the cause with plain if-rules over SQL counts. AI is used only for "Suggest a fix", after the owner allows it.
**Why:** the same numbers always give the same answer, it can be tested, it costs nothing, and it is quick enough to run while an alert is being sent. An AI could also invent a reason; a rule can only point at numbers that exist.

## 38. A fix has to win on real calls
**Decision:** both prompts run on up to 3 calls that failed and 1 that worked. If the current prompt passes them all, the report says the problem couldn't be repeated. A call the model couldn't answer (busy, free limit) isn't counted for either side.
**Why:** a prompt that only sounds better is not a fix. Counting a rate limit as a failed answer would make the current prompt look bad and the new one look good by luck.
**Limit:** the test uses this server's models and plain settings, not the app's own temperature, tools or answer schema. The page says so.
