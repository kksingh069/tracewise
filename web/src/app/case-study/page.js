import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/brand";
import ThemeToggle from "@/components/ThemeToggle";
import InView from "@/components/home/InView";

// "/case-study": how Tracewise was built and why, for anyone reviewing the project.

export const metadata = {
  title: "Case study - Tracewise",
  description: "Why I built Tracewise, how it works, what was hard and what comes next.",
};

const REPO = "https://github.com/kksingh069/tracewise";

const NUMBERS = [
  ["134", "automated tests (112 for the API, 10 for the JavaScript SDK, 12 for the Python SDK)"],
  ["12", "database migrations, all plain SQL"],
  ["2", "SDKs, JavaScript and Python, that don't need any other package"],
  ["₹0", "to run, because Vercel, Neon and the AI models are all on free plans"],
];

// not: the other way, which I turned down. t: what I chose.
const DECISIONS = [
  {
    not: "Standing between your app and the AI",
    t: "Tracewise never sits in the middle",
    why: "Many tools like this stand between your app and the AI (a proxy). They hold your AI keys, and if they go down, so do you. I didn't want that. Your app talks to the AI itself and tells Tracewise afterwards. If Tracewise is down, your app doesn't even notice.",
  },
  {
    not: "Calling every answer a success",
    t: "Using a backup model is not a plain success",
    why: "On free plans the first model often refuses, and the app quietly asks another one. Most logs call that a success. Tracewise gives it its own name, \"fallback\", keeps every model it tried, and can warn you when it happens too often.",
  },
  {
    not: "Loading thousands of rows just to add them up",
    t: "Plain SQL, and the database does the maths",
    why: "I wrote normal SQL so anyone can read it. Totals, averages and p95 are worked out by functions inside Postgres, so the server doesn't have to load thousands of rows just to add them up. The tests run the same SQL on a real Postgres (PGlite).",
  },
  {
    not: "Cleaning the data after it arrives",
    t: "Hide private details before sending",
    why: "People type personal things into AI apps. Both SDKs hide emails, phone numbers and API keys on your own server, before anything is sent. What Tracewise never receives, it can't leak.",
  },
  {
    not: "Picking a model by its name",
    t: "Try the models, don't guess",
    why: "The Prompt Lab gives the same prompt to several models, and another AI marks the answers without knowing who wrote which. Then it picks the cheapest one that is almost as good as the best. Paying ten times more for one extra mark is rarely worth it.",
  },
  {
    not: "Asking an AI to guess what broke",
    t: "Rules find the cause, not AI",
    why: "When an alert goes off, the Investigator compares the bad calls with the 7 days before. It then says whose problem it is: the AI company's, your prompt's, or nobody's, because more people are using the app. I used fixed rules here because they are free, they always give the same answer, and you can check every sentence against a number. AI only helps in the next step, writing a better prompt.",
  },
  {
    not: "Trusting a prompt because it sounds better",
    t: "A fix has to prove itself",
    why: "Anyone can suggest a better prompt. So the new prompt and the old one both run on real calls: up to three that failed and one that worked. If the new one doesn't win, the report says so and you can't approve it.",
  },
  {
    not: "Filling the gaps with guesses",
    t: "No made-up numbers",
    why: "Example data is always marked as an example. Costs are marked as estimates. If Tracewise doesn't know something, it says so.",
  },
];

const HARD_PARTS = [
  ["The server goes to sleep too early", "On Vercel, a function can stop the moment it replies, before the record is sent. So the JavaScript SDK has flush(), which means \"send everything now\". Career OS does this after the reply, so the user never waits for it."],
  ["Long lists get slow", "The usual way to open page 500 makes the database count through all the pages before it. I remember where the last page ended and carry on from there (a cursor), so page 500 opens as fast as page 1."],
  ["Someone could misuse the alert address", "You can paste a web address for alerts. A bad person could paste a private one and make my server open it (this is called SSRF). So only Slack and Discord addresses work, redirects are not followed, and it gives up after 5 seconds."],
  ["A prompt could run inside Excel", "A cell that starts with = is a formula in Excel. Someone could send a prompt like =HYPERLINK(...) and it would run when you open the download. Those cells are now made safe first."],
  ["A report that said too much", "An early version said \"the AI answered, then your app failed\", but the app had never told us which models it tried. It was only a guess. Now the report says it doesn't know, and shows you how to send that information."],
  ["Too many alert messages", "You get one message when something breaks and one when it's fine again. Even if two servers check at the same moment, only one sends it."],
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
        <h1 className="mt-5 text-[clamp(2.4rem,6vw,4rem)] font-medium">I wanted to know what the AI was really doing.</h1>
        <p className="mt-6 text-lg leading-relaxed text-muted">
          Apps that use AI can go wrong without anyone noticing. A free model says &quot;limit reached&quot;, the app asks another one, and the user
          waits a few seconds longer for an answer that looks fine. Tracewise is a free, open-source tool that writes down every call, every model
          it tried and what it cost, so you can see this happening.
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
          <Label>01 - The problem</Label>
          <h2 className="mt-4 text-3xl font-semibold">The log said &quot;success&quot;. The user was still waiting.</h2>
        </div>
        <div className="flex flex-col gap-4 text-[15px] leading-relaxed text-muted">
          <p>
            It started with Career OS, another app I built. You tell it your goal and it makes a plan with Gemini. On the free plan, the first model
            often said no (error <code className="font-mono text-text">429</code>, &quot;too many requests&quot;), so my app asked the next one.
            Everything seemed to work. But I couldn&apos;t answer simple questions. How often does this happen? How long do people wait? Is my new
            prompt better than the old one? What does each user cost me?
          </p>
          <p>
            Some tools could answer part of this, but most wanted to sit between my app and the AI, or wanted money. I wanted something free that a
            small team can use, that never touches their AI keys, and that shows clearly when a backup model had to step in.
          </p>
        </div>
      </section>

      <section className="mt-20">
        <Label>02 - How it fits together</Label>
        <h2 className="mt-4 max-w-2xl text-3xl font-semibold">Three small parts, and none of them get in your app&apos;s way.</h2>
        <div className="mt-8 grid items-center gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
          <Box title="Your app + SDK" sub="JavaScript or Python. Notes each AI call, hides private details, sends it in the background." />
          <Arrow label="HTTPS + API key" />
          <Box title="Tracewise API" sub="Express on Vercel. Checks the key, saves the call, looks at your alert limits." accent />
          <Arrow label="SQL" />
          <Box title="Postgres (Neon)" sub="Keeps the calls, teams and alerts, and works out the numbers for every chart." />
        </div>
        <div className="mt-2 grid gap-2 md:grid-cols-3">
          <Box title="Dashboard" sub="Next.js 16. The website where you look at everything." />
          <Box title="Slack / Discord" sub="One message when something breaks, one when it's fine again." />
          <Box title="Groq, then Gemini" sub="The AI models behind the Prompt Lab, the evals and the suggested fixes." />
        </div>
        <p className="mt-4 text-sm text-muted">
          Your app still talks to the AI directly. Tracewise is told afterwards, so your app never waits for it.
        </p>
      </section>

      <section className="mt-20">
        <Label>03 - Decisions</Label>
        <h2 className="mt-4 text-3xl font-semibold">What I chose, and why.</h2>
        {/* Every decision is a choice between two ways: the one I crossed out, and the one I took. */}
        <ul className="mt-10 border-b border-line">
          {DECISIONS.map((d) => (
            <li key={d.t}>
              <InView amount={0.5} className="grid gap-x-12 gap-y-4 border-t border-line py-8 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:py-10">
                <div>
                  <s className="tw-strike text-[15px] text-muted">{d.not}</s>
                  <h3 className="mt-2 text-[clamp(1.6rem,3.4vw,2.35rem)] leading-[1.08] font-semibold tracking-[-0.03em] text-balance">{d.t}</h3>
                </div>
                <p className="text-[15px] leading-relaxed text-muted md:pt-1">{d.why}</p>
              </InView>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-20 grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div className="lg:sticky lg:top-16 lg:self-start">
          <Label>04 - The hard parts</Label>
          <h2 className="mt-4 text-3xl font-semibold">Small things that could have gone badly wrong.</h2>
        </div>
        <dl className="flex flex-col divide-y divide-line border-y border-line">
          {HARD_PARTS.map(([t, d]) => (
            <div key={t} className="grid gap-2 py-7 sm:grid-cols-[13rem_1fr] sm:gap-8">
              <dt className="font-medium">{t}</dt>
              <dd className="text-sm leading-relaxed text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-20 grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div>
          <Label>05 - What it does today</Label>
          <h2 className="mt-4 text-3xl font-semibold">Built one piece at a time, all of it live.</h2>
        </div>
        <ul className="flex flex-col gap-2 text-[15px] text-muted">
          {[
            "A home screen with the numbers that matter: how many calls, how slow, how many failed, and what they cost",
            "A list of every call. Open one to see the question, the answer and each model it tried",
            "A page for each user of your app, known only by an id, so no names or emails are needed",
            "Old and new prompts side by side, a Lab to make prompts shorter, and saved tests to check them",
            "Alerts and a monthly budget, sent to Slack, Discord or email",
            "Investigator: says why something broke, and can test a better prompt on the calls that failed",
            "Teams: the owner approves everyone who joins, and there is a record of who changed what",
            "Sign-in with GitHub or Google, and old calls deleted after 7, 30 or 90 days, your choice",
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
          <Label>06 - Next</Label>
          <h2 className="mt-4 text-3xl font-semibold">What I&apos;d build next.</h2>
        </div>
        <ul className="flex flex-col gap-2 text-[15px] text-muted">
          {[
            "For answers that appear word by word: how long until the first word shows up",
            "Prices that update by themselves, instead of a list I edit by hand",
            "AI agents that take many steps, shown step by step instead of as one call",
            "Run it on your own computer or server with one Docker command",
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
