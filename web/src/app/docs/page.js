import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/brand";
import ThemeToggle from "@/components/ThemeToggle";
import DocsNav from "@/components/DocsNav";

// "/docs": the public documentation. Everything a new user needs to connect an app.

export const metadata = {
  title: "Docs — Tracewise",
  description: "Connect any app to Tracewise in a few minutes: the JavaScript SDK, the HTTP API, alerts, teams and limits.",
};

const API = "https://tracewise-api-ten.vercel.app";

const SECTIONS = [
  ["start", "Quick start"],
  ["sdk", "JavaScript SDK"],
  ["python", "Python SDK"],
  ["users", "Users & tags"],
  ["serverless", "Serverless apps"],
  ["http", "HTTP API (any language)"],
  ["status", "What the statuses mean"],
  ["alerts", "Alerts & budgets"],
  ["investigator", "Investigator"],
  ["prompts", "Prompts, Lab & evals"],
  ["teams", "Teams & roles"],
  ["privacy", "Privacy & data"],
  ["limits", "Free plan limits"],
  ["faq", "Questions"],
];

const PY_CODE = `from tracewise import Tracewise
tw = Tracewise(api_key=os.environ["TRACEWISE_API_KEY"])

with tw.trace("roadmap_draft", user=user.id, prompt_version="planner v2") as span:
    span.set_input({"prompt": prompt})
    for model in ["gemini-3.8-flash", "gemini-3.7-flash"]:
        try:
            answer = span.attempt(model, lambda: call_model(model, prompt), provider="gemini")
            break
        except Exception:
            continue  # this model failed: try the next one`;

function Code({ children, title }) {
  return (
    <figure className="tw-edge my-4 overflow-hidden rounded-2xl border border-line bg-card-2">
      {title && <figcaption className="border-b border-line px-4 py-2 font-mono text-xs text-muted">{title}</figcaption>}
      <pre className="p-4 font-mono text-[12.5px] leading-relaxed break-words whitespace-pre-wrap sm:overflow-x-auto sm:text-[13px] sm:break-normal sm:whitespace-pre">{children}</pre>
    </figure>
  );
}

function H2({ id, children }) {
  return (
    <h2 id={id} className="mt-14 scroll-mt-20 text-2xl lg:scroll-mt-8 font-semibold tracking-[-0.02em] first:mt-0">
      <a href={`#${id}`} className="hover:text-accent">
        {children}
      </a>
    </h2>
  );
}

const P = ({ children }) => <p className="mt-3 leading-relaxed break-words text-muted [&_code]:font-mono [&_code]:text-[13px] [&_code]:text-text [&_strong]:font-medium [&_strong]:text-text">{children}</p>;

function Table({ head, rows }) {
  return (
    <>
      {/* Phones: one small card per row, so nothing is cut off. */}
      <dl className="my-4 flex flex-col gap-2 sm:hidden">
        {rows.map((r, i) => (
          <div key={i} className="tw-edge rounded-2xl border border-line bg-card-2 px-4 py-3">
            <dt className="font-mono text-[13px] break-words">{r[0]}</dt>
            {r.slice(1).map((c, j) => (
              <dd key={j} className="mt-1 text-sm leading-relaxed text-muted">
                {r.length > 2 && <span className="text-xs text-muted/70">{head[j + 1]}: </span>}
                {c}
              </dd>
            ))}
          </div>
        ))}
      </dl>
      {/* Bigger screens: a normal table. */}
      <div className="tw-edge tw-edge-inside my-4 hidden overflow-x-auto rounded-2xl border border-line sm:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-card-2 text-xs text-muted">
            <tr>
              {head.map((h) => (
                <th key={h} className="px-4 py-2.5 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line align-top">
                {r.map((c, j) => (
                  <td key={j} className={j === 0 ? "px-4 py-2.5 font-mono text-[13px] whitespace-nowrap" : "px-4 py-2.5 text-muted"}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function DocsPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-10">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-5">
          <Brand />
          <span className="rounded-full bg-card-2 px-3 py-1 font-mono text-xs text-muted">Docs</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/" className="hidden items-center gap-1.5 text-sm text-muted hover:text-text sm:inline-flex">
            <ArrowLeft className="size-4" aria-hidden="true" /> Home
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-8 sm:mt-12 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
        <DocsNav sections={SECTIONS} />

        <article className="tw-rise min-w-0 max-w-3xl">
          <h1 className="text-[2.5rem] leading-tight font-semibold tracking-[-0.024em] sm:text-5xl">Connect your app</h1>
          <P>
            Tracewise works with <strong>any app, in any language, hosted anywhere</strong>: Vercel, AWS, your own server. Your code can live on
            GitHub, Bitbucket, GitLab or nowhere at all; Tracewise never reads it. Your app sends traces to Tracewise with an API key, and that&apos;s the
            whole connection.
          </P>

          <H2 id="start">Quick start</H2>
          <ol className="mt-4 flex list-decimal flex-col gap-3 pl-5 break-words text-muted marker:font-mono marker:text-accent [&_code]:font-mono [&_code]:text-[13px] [&_code]:text-text">
            <li>
              <Link href="/" className="text-accent">Sign in</Link> with GitHub or Google.
            </li>
            <li>Create a project and name it after your app.</li>
            <li>
              Open <strong className="font-medium text-text">Settings → API keys → Create key</strong>. Copy the key now: it starts with <code>tw_live_</code> and is
              shown once.
            </li>
            <li>
              Put it in your app&apos;s environment as <code>TRACEWISE_API_KEY</code> (never in your code or in git).
            </li>
            <li>Install the SDK and wrap your AI calls (below). The first trace shows up on the Overview within seconds.</li>
          </ol>

          <H2 id="sdk">JavaScript SDK</H2>
          <P>
            Works in Node.js 18+ (Next.js, Express, workers). No dependencies. It sends traces in the background in batches, retries when the network
            hiccups, and <strong>never breaks your app</strong>: if Tracewise is down, traces are dropped and your code carries on.
          </P>
          <Code title="Terminal">npm install tracewise-js</Code>
          <Code title="Wrap a call — and every model you try">{`import { createTracewise } from "tracewise-js";

const tw = createTracewise({ apiKey: process.env.TRACEWISE_API_KEY });

const plan = await tw.trace("roadmap_draft", async (span) => {
  span.setInput({ prompt });
  span.setPromptVersion("planner v2");

  for (const model of ["gemini-3.8-flash", "gemini-3.7-flash"]) {
    try {
      return await span.attempt(model, () => callModel(model, prompt), {
        provider: "gemini",
        tokens: (res) => ({ input: res.usage?.input, output: res.usage?.output }),
      });
    } catch {
      // this model failed — the loop tries the next one
    }
  }
  throw new Error("All models failed");
});`}</Code>
          <P>
            <strong>Wrap each model you try</strong> with <code>span.attempt()</code>. Then a call that failed on one model and succeeded on the next shows up as a{" "}
            <em>fallback</em>, with the time lost on the first model, instead of looking like a plain success.
          </P>
          <Table
            head={["Option", "Default", "What it does"]}
            rows={[
              ["apiKey", "—", "Your project's key. Without it, the SDK does nothing (handy in tests)."],
              ["endpoint", API, "Where traces go. Change it if you run Tracewise yourself."],
              ["flushIntervalMs", "2000", "Send queued traces at least this often."],
              ["maxBatch", "50", "…or as soon as this many are waiting."],
              ["retries", "2", "Retries on network errors, 429 and 5xx. Other 4xx are dropped."],
              ["redact", "true", "Mask emails, phone numbers and API keys before sending."],
              ["debug", "false", "Log dropped traces to the console."],
            ]}
          />
          <Table
            head={["Span method", "Use it to"]}
            rows={[
              ["attempt(model, fn, opts)", "Wrap one model call. Records ok/failed, latency, HTTP status, tokens."],
              ["setInput(v) / setOutput(v)", "Save the prompt and response (the return value is saved by default)."],
              ["setTokens(in, out)", "Save token counts if your model returns them."],
              ["setPromptVersion(v)", "Label which prompt you used, e.g. \"planner v2\"."],
              ["setUser(id)", "Say which of your users made the call (an id, not an email)."],
              ["setTag(key, value)", "Anything else to filter by later, e.g. plan = \"pro\"."],
            ]}
          />

          <H2 id="python">Python SDK</H2>
          <P>
            Same idea, same masking, no dependencies (Python 3.9+). A background thread sends traces in batches, and anything left is sent when
            your program exits.
          </P>
          <Code title="Terminal">{`pip install "git+https://github.com/kksingh069/tracewise#subdirectory=packages/sdk-python"`}</Code>
          <Code title="One block = one AI call">{PY_CODE}</Code>
          <P>
            Also: <code className="font-mono">{`@tw.traced("name")`}</code> as a decorator, <code className="font-mono">span.attempt_async()</code> for
            async clients, and <code className="font-mono">tw.flush()</code> at the end of a serverless function.
          </P>

          <H2 id="users">Users & tags</H2>
          <P>
            Call <code>span.setUser(user.id)</code> to fill the <strong>Users</strong> page: calls, errors, cost and sessions for each person using your app.
            Send your own user id, never an email or a name. Tags like <code>span.setTag(&quot;plan&quot;, &quot;pro&quot;)</code> can be filtered on the Traces
            page as <code>plan=pro</code>.
          </P>

          <H2 id="serverless">Serverless apps (Vercel, Netlify, Lambda)</H2>
          <P>A serverless function can be frozen right after it responds, before the background send. Flush first:</P>
          <Code>{`const result = await tw.trace("roadmap_draft", run);
await tw.flush();
return Response.json(result);`}</Code>

          <H2 id="http">HTTP API (any language)</H2>
          <P>
            No SDK for your language yet? Send traces with any HTTP client: PHP, Java, Go, Ruby, .NET. Up to 100 traces per request.
          </P>
          <Code title="curl">{`curl -X POST ${API}/v1/ingest/traces \\
  -H "Authorization: Bearer $TRACEWISE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "traces": [{
      "id": "6f1c1d1e-7a43-4c3e-9f3a-2b8f3c2a9d10",
      "name": "summarise_ticket",
      "status": "fallback",
      "startedAt": "2026-12-24T10:15:00Z",
      "latencyMs": 2410,
      "finalModel": "gemini-3.7-flash",
      "input": { "system": "Summarise the ticket in 2 sentences.", "user": "My order never arrived…" },
      "output": "The customer is asking about a missing order.",
      "tokensIn": 812, "tokensOut": 240,
      "userRef": "usr_170",
      "tags": { "plan": "pro" },
      "attempts": [
        { "provider": "gemini", "model": "gemini-3.8-flash", "ok": false, "httpStatus": 429, "errorCode": "rate_limit", "latencyMs": 310 },
        { "provider": "gemini", "model": "gemini-3.7-flash", "ok": true, "httpStatus": 200, "latencyMs": 2100 }
      ]
    }]
  }'`}</Code>
          <Table
            head={["Field", "Required", "Notes"]}
            rows={[
              ["id", "yes", "A UUID you make. Sending the same id twice stores it once, so retries are safe."],
              ["name", "yes", "Which feature made the call, e.g. roadmap_draft (up to 120 characters)."],
              ["status", "yes", "success, fallback or error."],
              ["startedAt", "yes", "ISO time with a time zone, e.g. 2026-12-24T10:15:00Z."],
              ["latencyMs", "yes", "Total time for the whole call, in milliseconds."],
              ["finalModel", "no", "The model that answered."],
              ["input / output", "no", "The prompt and the answer, as text or any JSON. Leave them out and the trace page has no text to show. The HTTP API saves them as you send them, so mask private data first. Over 32,000 characters is cut, and marked as cut."],
              ["error", "no", "Error message, up to 2,000 characters."],
              ["tokensIn / tokensOut", "no", "Token counts, for the cost estimate."],
              ["promptVersion, userRef, tags", "no", "For filters, the Users page and prompt comparisons. Up to 20 tags."],
              ["attempts", "no", "Up to 10 models tried, in order: provider, model, ok, latencyMs, and optionally httpStatus, errorCode, tokens."],
            ]}
          />
          <Table
            head={["Answer", "Means"]}
            rows={[
              ["202", "Saved. The body says how many were accepted and how many were duplicates."],
              ["400", "Something in the batch is wrong; the message says which field."],
              ["401", "Missing, unknown or revoked API key."],
              ["429", "The project used its traces for this month."],
            ]}
          />

          <H2 id="status">What the statuses mean</H2>
          <Table
            head={["Status", "When"]}
            rows={[
              ["success", "The first model answered."],
              ["fallback", "A model failed, but a later one answered. Your user was fine, but it cost time."],
              ["error", "Every model failed, or your code threw an error."],
            ]}
          />

          <H2 id="alerts">Alerts & budgets</H2>
          <P>
            On the <strong>Alerts</strong> page, create rules like &quot;error rate over the last hour above 5%&quot;, or for p95 latency, fallback rate,
            number of calls or cost. Each rule notifies <strong>once when it breaks and once when it recovers</strong>. The project owner gets an email
            (you can turn that off), and a Slack or Discord webhook sends messages there too. A monthly budget warns at 80% and at 100%. Rules are checked when your app sends traces (at most once a minute), and once a
            day.
          </P>

          <H2 id="investigator">Investigator</H2>
          <P>
            When an alert fires, Tracewise compares that period with the 7 days before it and writes a report: what broke, when it started, which users were
            affected, and whether the cause is the AI company, your prompt or how much your app is used. The email and the Slack message say the likely reason too. You can also
            start one yourself. Reports come from your saved numbers and fixed rules, <strong>not from an AI</strong>, so your prompts stay in Tracewise.
          </P>
          <P>
            When a prompt can be the cause, <strong>Suggest a fix</strong> writes a new one and runs both prompts on up to 3 calls that failed and 1 that worked. You see how many
            each one passed, and only a prompt that did better without breaking a call that works can be approved. Approving saves the test as an eval; you copy the prompt into your
            app yourself. This needs <code className="font-mono">input</code> sent as <code className="font-mono">{"{ system, user }"}</code> or as chat messages, and the project&apos;s owner has to allow it, because
            those calls are sent to Groq or Google. Each project gets 3 fixes a day.
          </P>

          <H2 id="prompts">Prompts, Lab & evals</H2>
          <P>
            The <strong>Prompts</strong> section has three parts. <strong>Versions</strong> compares every prompt version your app has used (from{" "}
            <code className="font-mono">span.setPromptVersion()</code>): errors, fallbacks, speed, tokens and cost per 1,000 calls, so you can see whether
            &quot;planner v2&quot; really beat v1.
          </P>
          <P>
            The <strong>Lab</strong> takes any prompt and gives you its token count on each model (exact for Gemini, estimated for GPT-OSS), a shorter version that asks for the same thing,
            and a model to use. With testing on, both prompts run on every model and a grader scores each answer 1–10{" "}
            <strong>without knowing which model wrote it</strong>. Tracewise then picks the cheapest answer within 1 point of the best one.
          </P>
          <P>
            <strong>Evals</strong> are saved tests: a prompt with <code className="font-mono">{"{{input}}"}</code> in it (one or two versions), up to 4 test
            inputs, and rules every answer must pass: valid JSON, contains / doesn&apos;t contain some text, a word limit, or an AI judge (&quot;gives
            practical steps&quot;, passes at 7/10). Run it after every prompt change.
          </P>
          <P>
            The Lab and evals use GPT-OSS on Groq and Google&apos;s Gemini models with the Tracewise server&apos;s own keys, so prompts you type there are sent to Groq and Google. Don&apos;t
            paste secrets or personal data. Each project gets 20 Lab runs and 10 eval runs a day.
          </P>

          <H2 id="teams">Teams & roles</H2>
          <Table
            head={["Role", "Can"]}
            rows={[
              ["viewer", "See everything: traces, users, alerts, settings. Change nothing."],
              ["member", "Also create and revoke API keys, manage alert rules and the budget, run the Lab, build and run evals."],
              ["owner", "Everything, including people, the webhook, how long traces are kept, renaming and deleting."],
            ]}
          />
          <P>
            Owners invite people on the <strong>Team</strong> page with a link that works until they cancel it. Opening the link only sends a request: the owner approves each person before they can see anything. Members stay until the owner removes them or they leave. Every important change is recorded
            on the <strong>Activity</strong> page.
          </P>

          <H2 id="privacy">Privacy & data</H2>
          <P>
            The SDK masks emails, phone numbers and API keys in prompts and responses <strong>before they leave your app</strong>. API keys and invite links are
            stored only as hashes. Still, prompts can contain your users&apos; data: only connect an app you&apos;re allowed to send that data from, and check
            your company&apos;s rules first. Each project chooses to keep traces for 7, 30 or 90 days (Settings); older ones are deleted every night.
            Tracewise is open source, so you can also run it on your own servers.
          </P>

          <H2 id="limits">Free plan limits</H2>
          <Table
            head={["What", "Limit"]}
            rows={[
              ["Projects you own", "3 (projects you're invited to don't count)"],
              ["People per project", "10"],
              ["Active API keys per project", "10"],
              ["Traces per project per month", "10,000"],
              ["Alert rules per project", "10"],
              ["CSV export", "10,000 rows at a time"],
              ["Prompt Lab runs", "20 per project per day"],
              ["Evals", "10 per project, 10 runs a day, 4 test inputs and 2 prompt versions each"],
              ["Traces kept", "7, 30 or 90 days (you choose)"],
            ]}
          />

          <H2 id="faq">Questions</H2>
          <P>
            <strong>My code is on Bitbucket, not GitHub. Can I use Tracewise?</strong> Yes. GitHub or Google is only how <em>you</em> sign in to the dashboard. Your
            app connects with an API key, wherever its code lives.
          </P>
          <P>
            <strong>Does Tracewise see my model API keys?</strong> No. Your app calls the model itself, and only sends Tracewise what happened.
          </P>
          <P>
            <strong>Will it slow my app down?</strong> No. Traces are sent in the background, in batches, after your code has its answer.
          </P>
          <P>
            <strong>Where is the code?</strong>{" "}
            <a href="https://github.com/kksingh069/tracewise" className="text-accent">
              github.com/kksingh069/tracewise
            </a>
          </P>
        </article>
      </div>
    </div>
  );
}
