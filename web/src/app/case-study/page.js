import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/brand";
import ThemeToggle from "@/components/ThemeToggle";

// "/case-study": how Tracewise was built and why, for anyone reviewing the project.

export const metadata = {
  title: "Case study — Tracewise",
  description: "How Tracewise was designed and built: the problem, the architecture, the decisions and what's next.",
};

const REPO = "https://github.com/kksingh069/tracewise";

const NUMBERS = [
  ["127", "automated tests (105 API, 10 JavaScript SDK, 12 Python SDK)"],
  ["12", "SQL migrations, with stored functions for every dashboard number"],
  ["2", "SDKs, both with zero dependencies"],
  ["₹0", "to run: Vercel, Neon and free model APIs"],
];

const DECISIONS = [
  {
    t: "No proxy in the middle",
    why: "Most tools sit between your app and the model, so they hold your model keys and add a hop to every call. Tracewise only hears what happened, after it happened. If Tracewise goes down, your app doesn't notice.",
  },
  {
    t: "A fallback is its own status",
    why: "Free tiers fail often, and apps quietly retry on another model. A log calls that a success. Tracewise records every model tried, so \"success after 310 ms lost to a 429\" is visible and can be alerted on.",
  },
  {
    t: "Plain SQL, with stored functions for the numbers",
    why: "Simple reads and writes are plain queries. Anything that adds things up (p95, error rates, sessions, prompt versions) is a Postgres function, so the maths happens next to the data in one round trip, and is tested on a real Postgres (PGlite) in CI.",
  },
  {
    t: "Mask before it leaves the app",
    why: "Prompts contain people's data. Both SDKs mask emails, phone numbers and API keys on the user's server, before sending. The server never had them, so it can't leak them.",
  },
  {
    t: "Test models; don't guess",
    why: "The Prompt Lab runs a prompt on several models and has a grader score the answers blind (shuffled, unlabelled). The pick is the cheapest answer within one point of the best: a 9/10 that costs ten times more is rarely worth it.",
  },
  {
    t: "Rules find the cause, not AI",
    why: "When an alert fires, the Investigator compares the bad calls with the 7 days before and says who has to act: the AI company, your prompt, or nobody, because traffic grew. Rules are free, give the same answer every time, and every sentence can be traced back to a number. AI is only used for the next step, writing a better prompt.",
  },
  {
    t: "A fix needs proof",
    why: "A suggested prompt runs next to the old one on real calls: up to three that failed, and one that worked. If it doesn't win, the report says so and it can't be approved. A suggestion that only sounds good is how the next problem starts.",
  },
  {
    t: "Nothing made up",
    why: "No demo data in real projects, costs labelled as estimates from an editable price list, and an \"Example\" label on the landing page's sample dashboard. Every number someone sees is real or says it isn't.",
  },
];

const HARD_PARTS = [
  ["Serverless freezes", "A Vercel function can stop as soon as it responds, before traces are sent. The JS SDK exposes flush(), and Career OS sends traces with Next.js after(), so users never wait."],
  ["Fast paging over millions of rows", "Traces are paged with a (started_at, id) cursor instead of OFFSET, so page 500 is as fast as page 1."],
  ["Webhooks without SSRF", "Alert webhooks only go to Slack or Discord hosts, never follow redirects, and time out after 5 seconds, so a webhook can't be used to reach internal addresses."],
  ["CSV formula injection", "Exported cells starting with = + - @ are escaped, so a prompt like =HYPERLINK(...) can't run in someone's spreadsheet."],
  ["A report that claims too much", "An early version said \"the AI answered, then your app failed\" when the app had never sent which models it tried. It was a guess. Now the report says the calls don't tell why they failed, and how to send that information."],
  ["Alerts that don't spam", "Each rule notifies once when it breaks and once when it recovers, and rules are claimed in SQL so two servers never send the same message."],
];

function Label({ children }) {
  return <span className="font-mono text-[12px] tracking-[0.08em] text-muted uppercase">{children}</span>;
}

function Box({ title, sub, accent }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 rounded-2xl border px-4 py-3 ${accent ? "border-accent/60 bg-accent/10" : "border-line bg-card"}`}>
      <span className="text-sm font-semibold">{title}</span>
      <span className="text-xs text-muted">{sub}</span>
    </div>
  );
}

function Arrow({ label }) {
  return (
    <div className="flex items-center justify-center gap-2 py-1 text-[11px] text-muted md:flex-col md:py-0">
      <ArrowRight className="size-4 rotate-90 text-accent md:rotate-0" aria-hidden="true" />
      <span className="font-mono">{label}</span>
    </div>
  );
}

export default function CaseStudyPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-5">
          <Brand />
          <span className="rounded-full bg-card-2 px-3 py-1 font-mono text-xs text-muted">Case study</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/" className="hidden items-center gap-1.5 text-sm text-muted hover:text-text sm:inline-flex">
            <ArrowLeft className="size-4" aria-hidden="true" /> Home
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <section className="mt-16 max-w-3xl">
        <Label>Case study · 2026 · Krishna Kant Singh</Label>
        <h1 className="mt-5 text-[clamp(2.4rem,6vw,4rem)] font-medium">See what your AI calls actually did.</h1>
        <p className="mt-6 text-lg leading-relaxed text-muted">
          Apps that call AI models fail quietly: a model hits its free quota, the code retries on another, and the user waits three seconds longer
          for an answer that looks fine. Tracewise is an open-source tool that records every call, every model it tried, and what it cost, so
          those quiet failures show up before users notice.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/" className="inline-flex h-11 items-center gap-2 rounded-full bg-pill px-5 text-sm font-medium text-pill-ink">
            Open Tracewise <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
          <a href={REPO} className="inline-flex h-11 items-center gap-2 rounded-full border border-line px-5 text-sm font-medium">
            Read the code <ArrowUpRight className="size-4" aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {NUMBERS.map(([n, t]) => (
          <div key={t} className="tw-edge flex flex-col gap-2 rounded-3xl border border-line bg-card p-5">
            <span className="font-mono text-4xl font-semibold tracking-[-0.03em]">{n}</span>
            <span className="text-sm text-muted">{t}</span>
          </div>
        ))}
      </section>

      <section className="mt-20 grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div>
          <Label>01 — The problem</Label>
          <h2 className="mt-4 text-3xl font-semibold">A log line says &quot;success&quot;. The user waited 3 seconds.</h2>
        </div>
        <div className="flex flex-col gap-4 text-[15px] leading-relaxed text-muted">
          <p>
            I built Career OS, an app that turns a goal into a plan with Gemini. On free tiers, the first model often answered{" "}
            <code className="font-mono text-text">429</code>, so the app fell back to the next one. Everything &quot;worked&quot;, but I couldn&apos;t
            answer basic questions: how often does that happen? How much time does it cost? Which prompt version is better? What does each user cost?
          </p>
          <p>
            Existing tools answered some of this, but most need a proxy in front of the model or a paid plan. I wanted something a small team could run
            for free, that never touches their model keys, and that treats a fallback as a first-class event.
          </p>
        </div>
      </section>

      <section className="mt-20">
        <Label>02 — How it fits together</Label>
        <h2 className="mt-4 max-w-2xl text-3xl font-semibold">Three small parts, and nothing in your app&apos;s way.</h2>
        <div className="mt-8 grid items-center gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
          <Box title="Your app + SDK" sub="JavaScript or Python. Wraps each model call, masks data, sends in the background." />
          <Arrow label="HTTPS + API key" />
          <Box title="Tracewise API" sub="Express on Vercel. Checks the key and the data, stores it, checks alert rules." accent />
          <Arrow label="SQL" />
          <Box title="Postgres (Neon)" sub="Traces, attempts, teams, alerts. Stored functions compute every chart." />
        </div>
        <div className="mt-2 grid gap-2 md:grid-cols-3">
          <Box title="Dashboard" sub="Next.js 16. Overview, traces, users, prompts, alerts, team, activity." />
          <Box title="Slack / Discord" sub="Alert messages: once when a rule breaks, once when it recovers." />
          <Box title="Groq, then Gemini" sub="Only for the Prompt Lab and evals, with the server's own keys." />
        </div>
        <p className="mt-4 text-sm text-muted">
          Your app keeps calling the model directly. Tracewise is told what happened afterwards, so it can never slow down or break a call.
        </p>
      </section>

      <section className="mt-20">
        <Label>03 — Decisions</Label>
        <h2 className="mt-4 text-3xl font-semibold">What I chose, and why.</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-2">
          {DECISIONS.map((d, i) => (
            <li key={d.t} className="flex flex-col gap-2 rounded-3xl border border-line bg-card p-6">
              <span className="font-mono text-xs text-accent">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="text-lg font-semibold">{d.t}</h3>
              <p className="text-sm leading-relaxed text-muted">{d.why}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-20 grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div>
          <Label>04 — The hard parts</Label>
          <h2 className="mt-4 text-3xl font-semibold">Small problems that would have bitten in production.</h2>
        </div>
        <dl className="flex flex-col divide-y divide-line border-y border-line">
          {HARD_PARTS.map(([t, d]) => (
            <div key={t} className="grid gap-1 py-4 sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt className="font-medium">{t}</dt>
              <dd className="text-sm leading-relaxed text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-20 grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div>
          <Label>05 — What it does today</Label>
          <h2 className="mt-4 text-3xl font-semibold">Built in phases, each one shipped.</h2>
        </div>
        <ul className="flex flex-col gap-2 text-[15px] text-muted">
          {[
            "Overview with p95 latency, error and fallback rates, cost per model, in your own time zone",
            "Traces with every attempt, filters, CSV export, and fast cursor paging",
            "Users and sessions, from an id your app sends (never a name or email)",
            "Prompt versions compared from real traffic; a Prompt Lab; evals with pass rules",
            "Alerts and monthly budgets to Slack, Discord or email",
            "Investigator: a report for every alert, and a better prompt tested on the calls that failed",
            "Teams with owner / member / viewer roles, invite links the owner approves, an activity log",
            "GitHub and Google sign-in, retention of 7, 30 or 90 days, privacy policy and terms",
          ].map((x) => (
            <li key={x} className="flex gap-3">
              <span className="mt-2.5 size-1.5 flex-none rounded-full bg-accent" aria-hidden="true" />
              {x}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-20 grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div>
          <Label>06 — Next</Label>
          <h2 className="mt-4 text-3xl font-semibold">What I&apos;d build next.</h2>
        </div>
        <ul className="flex flex-col gap-2 text-[15px] text-muted">
          {[
            "Streaming responses: time to first token as its own number",
            "Live prices pulled from each provider instead of an editable list",
            "Multi-step agents shown as a tree of spans, not one flat call",
            "Self-hosting in one command with Docker",
          ].map((x) => (
            <li key={x} className="flex gap-3">
              <span className="mt-2.5 size-1.5 flex-none rounded-full bg-muted" aria-hidden="true" />
              {x}
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-24 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-sm text-muted">
        <span>Built by Krishna Kant Singh</span>
        <div className="flex flex-wrap gap-4">
          <Link href="/docs" className="hover:text-text">Docs</Link>
          <a href={REPO} className="hover:text-text">GitHub</a>
          <Link href="/privacy" className="hover:text-text">Privacy</Link>
        </div>
      </footer>
    </div>
  );
}
