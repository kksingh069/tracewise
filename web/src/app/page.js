import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Bell, CircleCheck, FlaskConical, KeyRound, Rows3, ShieldCheck, TriangleAlert, Users, Wrench } from "lucide-react";
import { Brand, GitHubIcon } from "@/components/brand";
import SignInButton from "@/components/SignInButton";
import SignInNotice from "@/components/SignInNotice";
import ThemeToggle from "@/components/ThemeToggle";
import ApiStatus from "@/components/ApiStatus";
import Blob from "@/components/Blob";

// The public home page, from the design ("Landing" screen).
// Everything here describes what Tracewise really does today.

const REPO = "https://github.com/kksingh069/tracewise";
const WORKS_WITH = ["Gemini", "Groq", "OpenAI", "Anthropic", "Ollama", "LangChain", "LangGraph", "Next.js", "Express", "Python", "Any HTTP client"];

// "How it works" follows ONE call through Tracewise. Each step shows what you
// actually see at that point, not an icon.
function KeyVisual() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card-2 p-4">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>Career OS · API key</span>
        <span className="rounded-full bg-accent/15 px-2 py-0.5 text-accent">shown once</span>
      </div>
      <div className="flex items-center gap-2 overflow-hidden rounded-xl border border-dashed border-accent/50 bg-card px-3 py-2.5 font-mono text-[13px]">
        <KeyRound className="size-4 flex-none text-accent" aria-hidden="true" />
        <span className="truncate">tw_live_<span className="text-muted">••••••••••••••</span>8f2a</span>
      </div>
      <span className="font-mono text-[11px] text-muted">TRACEWISE_API_KEY=… → your app&apos;s .env</span>
    </div>
  );
}

function FallbackVisual() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card-2 p-4">
      <div className="flex items-center justify-between text-xs">
        <span className="font-mono">roadmap_draft</span>
        <span className="rounded-full bg-accent/15 px-2 py-0.5 font-medium text-accent">fallback · 2.4s</span>
      </div>
      {/* A tiny waterfall: the first model fails fast, the second answers. */}
      <div className="flex flex-col gap-2 font-mono text-[11px]">
        <div className="grid grid-cols-[4.5rem_1fr] sm:grid-cols-[5.5rem_1fr] items-center gap-3">
          <span className="text-muted">3.8 Flash</span>
          <span className="relative h-5 rounded-md bg-card">
            <span className="tw-reveal absolute inset-y-0 left-0 flex w-[18%] min-w-9 items-center justify-center rounded-md bg-bad/80 text-[10px] text-white">429</span>
          </span>
        </div>
        <div className="grid grid-cols-[4.5rem_1fr] sm:grid-cols-[5.5rem_1fr] items-center gap-3">
          <span className="text-muted">3.7 Flash</span>
          <span className="relative h-5 rounded-md bg-card">
            <span className="tw-reveal absolute inset-y-0 left-[calc(18%+3px)] flex w-[calc(82%-3px)] items-center justify-end rounded-md bg-ok/80 pr-1.5 text-[10px] text-black">200 · 2.1s</span>
          </span>
        </div>
        <div className="grid grid-cols-[4.5rem_1fr] sm:grid-cols-[5.5rem_1fr] gap-3 text-muted">
          <span />
          <span className="flex justify-between"><span>0s</span><span>2.4s</span></span>
        </div>
      </div>
      <span className="text-[11px] text-muted">Most logs just say &quot;success&quot; here. Tracewise also shows the first model that failed.</span>
    </div>
  );
}

function AlertVisual() {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-card-2 p-4">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className="flex size-5 items-center justify-center rounded bg-[#4a154b] text-[10px] font-bold text-white">#</span>
        <span>ai-alerts · Slack</span>
        <span className="ml-auto">2:14 PM</span>
      </div>
      <div className="flex gap-3 rounded-xl bg-card p-3">
        <span className="flex size-8 flex-none items-center justify-center rounded-lg bg-accent text-accent-ink">
          <Bell className="size-4" aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-col gap-1.5 text-[13px]">
          <span className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md border border-bad/40 bg-bad/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-bad-text uppercase">
              <TriangleAlert className="size-3" aria-hidden="true" /> Firing
            </span>
            <span className="font-semibold">Many fallbacks · Career OS</span>
          </span>
          <span className="text-muted">Fallback rate is <strong className="text-text">22%</strong> over the last hour (limit 20%).</span>
          <span className="mt-1 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1 rounded-md border border-ok/40 bg-ok/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-ok-text uppercase">
              <CircleCheck className="size-3" aria-hidden="true" /> Resolved
            </span>
            back to 14% at 3:02 PM
          </span>
        </div>
      </div>
      <span className="text-[11px] text-muted">One message when it breaks, one when it&apos;s fine again. That&apos;s all.</span>
    </div>
  );
}

function LabVisual() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card-2 p-4">
      <div className="flex items-center justify-between text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><FlaskConical className="size-3.5 text-accent" aria-hidden="true" /> Prompt Lab</span>
        <span className="rounded-full bg-ok/15 px-2 py-0.5 font-mono text-ok-text">−53% tokens</span>
      </div>
      <div className="flex flex-col gap-1.5 font-mono text-[11px]">
        <div className="flex items-center gap-2"><span className="w-10 text-muted">before</span><span className="h-2 flex-1 rounded-full bg-muted/30" /><span className="w-6 text-right">59</span></div>
        <div className="flex items-center gap-2"><span className="w-10 text-muted">after</span><span className="h-2 w-[47%] rounded-full bg-accent" /><span className="flex-1" /><span className="w-6 text-right">28</span></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-3">
        <div className="flex flex-col">
          <span className="text-[11px] text-muted">Best value, tested</span>
          <span className="text-lg font-semibold tracking-tight whitespace-nowrap">3.5 Flash-Lite</span>
        </div>
        <div className="flex gap-2 font-mono text-xs whitespace-nowrap">
          <span className="rounded-lg border border-line px-2 py-1">8/10</span>
          <span className="rounded-lg bg-accent px-2 py-1 font-semibold text-accent-ink">93% cheaper</span>
        </div>
      </div>
      <span className="text-[11px] text-muted">Example result. Another AI marks the answers without knowing who wrote them. The cheapest good one wins.</span>
    </div>
  );
}

// What a report looks like: the sentence, who has to act, the proof and the tested fix.
// The words are the ones the real report uses. `bad` of `calls`, hour by hour.
const HOURS = [[6, 0], [7, 0], [5, 0], [8, 0], [7, 1], [9, 6], [10, 8], [8, 7], [9, 8]];

function ReportVisual() {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-card-2 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <span className="max-w-sm text-xl leading-tight font-semibold tracking-[-0.02em]">It started with a new prompt version: v4</span>
        <span className="inline-flex items-center gap-2 rounded-xl bg-accent/15 px-3 py-1.5 text-[13px] font-medium text-accent">
          <Wrench className="size-4" aria-hidden="true" /> Your prompt or app
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex h-16 items-end gap-1" role="img" aria-label="Example: almost no failed calls, then most of them fail after version 4">
          {HOURS.map(([calls, bad], i) => (
            <span key={i} className="flex h-full flex-1 flex-col justify-end overflow-hidden rounded-t">
              <span className="bg-muted/35" style={{ height: `${(calls - bad) * 10}%` }} />
              <span className="bg-bad" style={{ height: `${bad * 10}%` }} />
            </span>
          ))}
        </div>
        <div className="grid grid-cols-9 font-mono text-[11px] text-muted">
          <span className="col-span-4">v3</span>
          <span className="text-accent">v4</span>
        </div>
      </div>
      <p className="border-l-2 border-line pl-3 text-[13px] text-muted">30 of 43 calls with this version failed. It wasn&apos;t used in the 7 days before.</p>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-3 text-[13px]">
        <span className="inline-flex items-center gap-2"><CircleCheck className="size-4 text-ok-text" aria-hidden="true" /> Better prompt, tested on your real calls</span>
        <span className="flex gap-2 font-mono text-xs whitespace-nowrap">
          <span className="rounded-lg border border-line px-2 py-1 text-muted">old 1/4</span>
          <span className="rounded-lg bg-accent px-2 py-1 font-semibold text-accent-ink">new 4/4</span>
        </span>
      </div>
      <span className="text-[11px] text-muted">Example report.</span>
    </div>
  );
}

const STEPS = [
  { tag: "Minute 1", title: "Make a project, copy one key", body: "Sign in with GitHub or Google and name the project after your app. Copy the key straight away, because we only show it once.", Visual: KeyVisual },
  { tag: "Minute 5", title: "Add it around your AI calls", body: "Put a few lines around the code that asks the AI. If one model fails and a backup answers, you see both, and how long your user waited.", Visual: FallbackVisual },
  { tag: "Every day", title: "Get a message when it breaks", body: "Choose your limits for errors, slow calls or cost. If one is crossed, you get a message on Slack, Discord or email.", Visual: AlertVisual },
  { tag: "Every week", title: "Pay less for the same answer", body: "Paste a prompt into the Lab. It writes a shorter one, tries it on cheaper models and shows you if the answers are still good.", Visual: LabVisual },
];

const NUMBERS = [
  { n: "₹0", t: "What it costs you. Tracewise itself runs on free plans, and there is no card to add." },
  { n: "5", t: "Minutes, roughly, from signing in to seeing your first call. Your AI keys stay with you." },
  { n: "100%", t: "Open source. You can read all the code, or run it on your own server." },
];

function Word({ children, delay, pill = false }) {
  return (
    <span className={pill ? "tw-word tw-word-pill" : "tw-word"} style={{ animationDelay: `${delay}s` }}>
      {children}
    </span>
  );
}

// A static picture of the dashboard (made with HTML, not a screenshot), clearly labelled as an example.
// The crew stands on the top edge of the dashboard and waves when you arrive.
function Crew() {
  const pair = (names, first) => (
    <span className="flex sm:gap-1 lg:gap-3">
      {names.map((who, i) => (
        <span key={who} className="tw-blob-climb" style={{ animationDelay: `${1.3 + (first + i) * 0.16}s` }}>
          <Blob who={who} size="var(--crew)" wave delay={2 + (first + i) * 0.22} />
        </span>
      ))}
    </span>
  );
  return (
    <div className="absolute inset-x-0 bottom-[calc(100%-var(--crew)*0.096)] flex justify-center overflow-hidden pt-3 [--crew:76px] sm:[--crew:104px] lg:justify-between lg:px-8 lg:[--crew:130px] xl:[--crew:150px]">
      {pair(["gemini", "claude"], 0)}
      {pair(["gpt", "groq"], 2)}
    </div>
  );
}

function ProductShot() {
  return (
    <div className="tw-rise relative mx-auto mt-28 max-w-5xl sm:mt-36 lg:mt-16" style={{ animationDelay: "0.9s" }}>
      <Crew />
      <div className="tw-edge tw-sheen rounded-[36px] border border-line bg-card p-3 shadow-[0_60px_120px_-50px_rgba(0,0,0,0.7)] sm:p-3.5">
        <div className="grid gap-3.5 md:grid-cols-[4fr_8fr]">
          <div className="flex flex-col gap-3.5">
            <div className="tw-edge flex flex-col gap-3.5 rounded-2xl border border-line bg-card-2 p-5">
              <span className="flex justify-between text-sm text-muted">
                AI calls · 7 days
                <span className="flex items-center gap-1.5 text-ok-text">
                  <span className="tw-live size-[7px] rounded-full bg-ok" /> Live
                </span>
              </span>
              <span className="font-mono text-5xl font-medium tracking-[-0.024em]">1,284</span>
              <span aria-hidden="true" className="flex gap-[3px]">
                {Array.from({ length: 30 }, (_, i) => (
                  <span key={i} className="tw-fade-in h-[18px] flex-1 rounded-sm" style={{ background: i < 28 ? "var(--yellow)" : "var(--line)", animationDelay: `${1.1 + i * 0.02}s` }} />
                ))}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3.5">
              <div className="tw-edge flex flex-col gap-2 rounded-2xl border border-line bg-card-2 p-4">
                <span className="text-[13px] text-muted">Slow calls</span>
                <span className="font-mono text-[26px]">3.8s</span>
              </div>
              <div className="tw-edge flex flex-col gap-2 rounded-2xl border border-line bg-card-2 p-4">
                <span className="text-[13px] text-muted">Errors</span>
                <span className="font-mono text-[26px] text-ok-text">1.2%</span>
              </div>
            </div>
          </div>
          <div className="tw-edge tw-on-accent flex flex-col gap-2.5 rounded-2xl bg-accent p-5 text-accent-ink">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Calls over time</span>
              <span className="rounded-full bg-accent-ink px-2.5 py-1 font-mono text-xs text-accent">↗ 18.2%</span>
            </div>
            <svg viewBox="0 0 700 220" width="100%" height="200" preserveAspectRatio="none" role="img" aria-label="Example line chart of AI calls rising over a week">
              <defs>
                <pattern id="lp" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="1.2" height="7" fill="#170800" opacity=".22" />
                </pattern>
              </defs>
              <path className="tw-fade-in" style={{ animationDelay: "1.4s" }} d="M0 170 C60 160 90 150 140 155 S230 120 280 128 S360 70 410 60 S480 100 520 92 S610 40 700 30 L700 220 L0 220 Z" fill="url(#lp)" />
              <path className="tw-draw" pathLength="1" style={{ animationDelay: "1.1s" }} d="M0 170 C60 160 90 150 140 155 S230 120 280 128 S360 70 410 60 S480 100 520 92 S610 40 700 30" fill="none" stroke="#170800" strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
              <rect x="400" y="0" width="22" height="220" rx="6" fill="#fff" opacity=".28" />
              <circle cx="410" cy="60" r="7" fill="#fff" stroke="#170800" strokeWidth="3" />
            </svg>
          </div>
        </div>
        <span className="mt-3 block text-center font-mono text-[11px] text-muted">Example dashboard</span>
      </div>
      {/* Floating chips, like real events in the app */}
      <div className="tw-float tw-edge absolute -bottom-8 left-2 hidden -rotate-3 items-center gap-3 rounded-2xl border border-line bg-card p-3.5 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.6)] sm:flex md:-left-12">
        <span className="flex size-9 items-center justify-center rounded-full bg-bad/15 font-semibold text-bad-text">!</span>
        <span className="flex flex-col gap-0.5">
          <span className="font-mono text-[13px]">gemini-3.8 · 429</span>
          <span className="text-xs text-muted">fell back to gemini-3.7 in 0.3s</span>
        </span>
      </div>
      <div className="tw-float tw-edge absolute top-24 right-2 hidden rotate-3 items-center gap-3 rounded-2xl border border-line bg-card p-3.5 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.6)] sm:flex md:-right-10" style={{ animationDelay: "-3s" }}>
        <Bell className="size-5 text-accent" aria-hidden="true" />
        <span className="flex flex-col gap-0.5">
          <span className="text-[13px]">Error rate back to 0.8%</span>
          <span className="text-xs text-ok-text">alert resolved · sent to Slack</span>
        </span>
      </div>
    </div>
  );
}

const CODE = (
  <>
    <span className="text-accent">import</span> {"{ createTracewise }"} <span className="text-accent">from</span> &quot;tracewise-js&quot;;
    {"\n"}
    <span className="text-accent">const</span> tw = createTracewise({"{ apiKey }"});
    {"\n\n"}
    <span className="text-accent">await</span> tw.trace(&quot;roadmap_draft&quot;, (span) =&gt;
    {"\n  "}span.attempt(&quot;gemini-3.8-flash&quot;, () =&gt; callModel(prompt)));
  </>
);

export default function Home() {
  return (
    <div className="w-full overflow-hidden">
      {/* Nav */}
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-6 sm:px-10">
        <Brand />
        <nav aria-label="Site" className="tw-edge hidden items-center gap-1 rounded-full border border-line bg-card p-1.5 md:flex">
          {[
            ["Product", "#features"],
            ["How it works", "#how"],
            ["Docs", "/docs"],
          ].map(([label, href], i) => (
            <Link key={label} href={href} className={i === 0 ? "flex min-h-10 items-center rounded-full bg-pill px-4 text-sm font-medium text-pill-ink" : "flex min-h-10 items-center rounded-full px-4 text-sm text-muted hover:text-text"}>
              {label}
            </Link>
          ))}
          <a href={REPO} className="flex min-h-10 items-center gap-2 rounded-full px-4 text-sm text-muted hover:text-text">
            <GitHubIcon className="size-4" /> GitHub
          </a>
        </nav>
        <div className="flex items-center gap-2.5">
          <ThemeToggle />
          <div className="hidden sm:block">
            <Suspense fallback={null}>
              <SignInButton size="sm" />
            </Suspense>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative mx-auto max-w-7xl px-5 pt-10 sm:px-10 sm:pt-14">
        <div aria-hidden="true" className="pointer-events-none absolute top-[380px] left-1/2 h-[700px] w-[1100px] -translate-x-1/2 bg-[radial-gradient(closest-side,rgba(255,106,43,0.42),rgba(255,106,43,0))] blur-[30px]" />
        <div className="relative flex flex-col items-center gap-7 text-center">
          <Link href="/docs#investigator" className="tw-rise tw-edge inline-flex items-center gap-2.5 rounded-full border border-line bg-card py-2 pr-4 pl-2.5 text-[13px]">
            <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-ink">NEW</span>
            It now tells you why something broke <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
          <h1 className="max-w-6xl text-[clamp(3.25rem,10vw,8rem)] leading-[0.94] font-medium tracking-[-0.032em]">
            <Word delay={0.05}>Every</Word> <Word delay={0.12}>AI</Word> <Word delay={0.19}>call,</Word>
            <br />
            <Word delay={0.3}>in</Word> <Word delay={0.42} pill>plain</Word> <Word delay={0.54}>sight.</Word>
          </h1>
          <p className="tw-rise max-w-2xl text-lg leading-relaxed text-pretty text-muted sm:text-xl" style={{ animationDelay: "0.6s" }}>
            When your app asks an AI something, Tracewise writes it down: the question, the answer, how long it took and what it cost.
            So when something goes wrong, you can open it and see exactly what happened.
          </p>
          <div className="tw-rise flex flex-col items-center gap-3" style={{ animationDelay: "0.7s" }}>
            <Suspense fallback={null}>
              <SignInButton />
            </Suspense>
            <Suspense fallback={null}>
              <SignInNotice />
            </Suspense>
          </div>
          <span className="tw-rise font-mono text-[13px] text-muted" style={{ animationDelay: "0.8s" }}>
            Free · open source · no credit card
          </span>
        </div>
        <ProductShot />
      </section>

      {/* Marquee */}
      <section aria-label="Works with" className="tw-reveal mt-24 overflow-hidden border-y border-line py-6">
        <div className="tw-marquee flex w-max">
          {[...WORKS_WITH, ...WORKS_WITH].map((m, i) => (
            <span key={i} className="flex items-center gap-7 pr-7 text-2xl font-medium tracking-[-0.02em] whitespace-nowrap text-muted sm:text-3xl" aria-hidden={i >= WORKS_WITH.length}>
              {m}
              <span aria-hidden="true" className="text-xl text-accent">✦</span>
            </span>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto flex max-w-7xl scroll-mt-10 flex-col gap-12 px-5 pt-28 sm:px-10">
        <div className="tw-reveal flex flex-wrap items-end justify-between gap-10">
          <div className="flex flex-col gap-4">
            <span className="font-mono text-[13px] tracking-[0.08em] text-muted uppercase">01 — Product</span>
            <h2 className="max-w-3xl text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.98] font-semibold tracking-[-0.036em]">Stop guessing what the AI did.</h2>
          </div>
          <p className="max-w-sm text-[17px] leading-relaxed text-muted">Free AI models often say &quot;limit reached&quot;. Your app quietly asks another one, and your user just waits longer. Here you can see it.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-12">
          <div className="tw-reveal tw-edge tw-sheen flex flex-col gap-6 rounded-[28px] border border-line bg-card p-7 md:col-span-7 sm:p-8">
            <div className="flex flex-col gap-2">
              <span className="font-mono text-[13px] tracking-[0.08em] text-accent uppercase">Backup models</span>
              <h3 className="text-[28px] font-semibold tracking-[-0.02em]">See every model it tried, not just the answer.</h3>
            </div>
            <div className="mt-auto flex flex-col gap-3.5">
              {[
                ["gemini-3.8", "0.3s", "bg-bad", { left: "0", width: "14%" }],
                ["gemini-3.7", "2.1s", "bg-accent", { left: "14%", right: "0" }],
              ].map(([model, t, color, pos]) => (
                <div key={model} className="grid grid-cols-[110px_minmax(0,1fr)_44px] items-center gap-3.5 sm:grid-cols-[150px_minmax(0,1fr)_50px]">
                  <span className="font-mono text-[13px]">{model}</span>
                  <div className="tw-hatch relative h-[30px] rounded-xl bg-card-2">
                    <div className={`absolute inset-y-0 rounded-[10px] ${color}`} style={pos} />
                  </div>
                  <span className="text-right font-mono text-[13px]">{t}</span>
                </div>
              ))}
              <div className="flex flex-wrap gap-2.5">
                <span className="rounded-full bg-bad/15 px-3 py-1.5 font-mono text-xs text-bad-text">429 · free limit used up</span>
                <span className="rounded-full bg-ok/15 px-3 py-1.5 font-mono text-xs text-ok-text">200 · answered</span>
              </div>
            </div>
          </div>

          <div className="tw-reveal tw-edge flex flex-col gap-5 rounded-[28px] bg-pill p-7 text-pill-ink md:col-span-5 sm:p-8">
            <span className="font-mono text-[13px] tracking-[0.08em] uppercase opacity-60">Alerts</span>
            <span className="text-[clamp(4rem,9vw,7.5rem)] leading-[0.9] font-medium tracking-[-0.04em]">
              5<span className="text-[0.35em] opacity-50">%</span>
            </span>
            <span className="text-[15px] opacity-70">Pick a limit, like 5% failed calls. Go over it and you get one message on Slack, Discord or email. You get one more when it&apos;s fine again.</span>
          </div>

          <div className="tw-reveal tw-edge tw-sheen grid gap-8 rounded-[28px] border border-line bg-card p-7 md:col-span-12 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] sm:p-8">
            <div className="flex flex-col gap-4">
              <span className="font-mono text-[13px] tracking-[0.08em] text-accent uppercase">Investigator</span>
              <h3 className="text-[clamp(1.9rem,4vw,2.9rem)] leading-[1.02] font-semibold tracking-[-0.03em]">What broke, and who has to fix it.</h3>
              <p className="max-w-sm text-[15px] leading-relaxed text-muted">
                When an alert goes off, Tracewise compares the bad calls with the week before. Then it tells you in one sentence what happened: the AI
                company had a problem, your prompt did, or more people are using your app. It uses fixed rules, not AI, so you can check how it got there.
              </p>
              <Link href="/docs#investigator" className="group mt-auto inline-flex w-fit items-center gap-1.5 text-sm text-accent">
                See how it works it out <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </div>
            <ReportVisual />
          </div>

          <div id="how" className="tw-reveal tw-edge tw-sheen flex scroll-mt-10 flex-col gap-5 rounded-[28px] border border-line bg-card p-7 md:col-span-5 sm:p-8">
            <div className="flex flex-col gap-2">
              <span className="font-mono text-[13px] tracking-[0.08em] text-accent uppercase">Setup</span>
              <h3 className="text-[28px] font-semibold tracking-[-0.02em]">A few lines of code. Any AI model.</h3>
            </div>
            <pre className="tw-edge overflow-hidden rounded-2xl border border-line bg-card-2 p-5 font-mono text-[12.5px] leading-7 break-words whitespace-pre-wrap">{CODE}</pre>
            <Link href="/docs" className="group inline-flex w-fit items-center gap-1.5 text-sm text-accent">
              Read the docs <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </div>

          <div className="tw-reveal tw-edge tw-sheen grid gap-4 rounded-[28px] border border-line bg-card p-7 sm:grid-cols-2 md:col-span-7 sm:p-8">
            {[
              [Users, "Work as a team", "Let people help, or only look. You approve everyone who joins, and you can see who changed what."],
              [ShieldCheck, "Private details stay hidden", "Our SDK hides emails, phone numbers and keys before anything leaves your app."],
              [Rows3, "See it per user", "Who uses the AI most, who keeps getting errors, and what each person costs you."],
              [ArrowUpRight, "Find any call", "Search by model, user, date or speed. Download the list for Excel when you need it."],
            ].map(([Icon, title, body]) => (
              <div key={title} className="flex flex-col gap-2">
                <Icon className="size-5 text-accent" aria-hidden="true" />
                <span className="font-medium">{title}</span>
                <span className="text-sm leading-relaxed text-muted">{body}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works: one call, from your code to a cheaper prompt */}
      <section className="mx-auto max-w-7xl px-5 pt-28 sm:px-10">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <span className="tw-reveal font-mono text-[13px] tracking-[0.08em] text-muted uppercase">02 — How it works</span>
            <h2 className="tw-reveal mt-5 text-[clamp(2.4rem,5.5vw,4.25rem)] leading-[0.95] font-semibold tracking-[-0.036em]">
              Follow one call
              <br />
              <span className="text-muted">from your code to</span> <span className="text-accent">a cheaper prompt.</span>
            </h2>
            <p className="tw-reveal mt-5 max-w-md text-[15px] leading-relaxed text-muted">
              Your app still talks to the AI directly. Tracewise doesn&apos;t sit in between and never sees your AI keys. It only gets told what happened.
            </p>
          </div>

          <ol className="relative flex flex-col gap-14">
            {STEPS.map(({ tag, title, body, Visual }, i) => (
              <li key={title} className="tw-reveal relative grid gap-5 pl-14 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:items-start md:gap-8">
                {/* A line to the next step, filling in orange as you scroll past. */}
                {i < STEPS.length - 1 && (
                  <>
                    <span aria-hidden="true" className="absolute top-10 -bottom-14 left-[19px] w-px bg-line" />
                    <span aria-hidden="true" className="tw-line-fill absolute top-10 -bottom-14 left-[19px] w-px origin-top bg-accent" />
                  </>
                )}
                <span className="absolute top-0 left-0 z-10 flex size-10 items-center justify-center rounded-full border border-accent/60 bg-bg font-mono text-sm text-accent">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="flex flex-col gap-2 pt-1.5">
                  <span className="font-mono text-[11px] tracking-[0.08em] text-accent uppercase">{tag}</span>
                  <h3 className="text-[22px] leading-tight font-semibold tracking-[-0.02em]">{title}</h3>
                  <p className="text-sm leading-relaxed text-muted">{body}</p>
                </div>
                <Visual />
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Numbers */}
      <section className="tw-reveal mx-auto max-w-7xl px-5 pt-28 sm:px-10">
        <span className="font-mono text-[13px] tracking-[0.08em] text-muted uppercase">03 — Why it&apos;s different</span>
        <div className="mt-8 grid border-t border-line md:grid-cols-3">
          {NUMBERS.map((x) => (
            <div key={x.n} className="flex flex-col gap-3.5 border-line py-9 md:border-r md:px-8 md:first:pl-0 md:last:border-r-0">
              <span className="font-mono text-7xl leading-none font-medium tracking-[-0.04em] sm:text-[88px]">{x.n}</span>
              <span className="max-w-xs text-base leading-relaxed text-muted">{x.t}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Final call to action */}
      <section className="tw-reveal mx-auto max-w-7xl px-5 pt-28 pb-10 sm:px-10">
        <div className="tw-edge tw-on-accent relative flex flex-col gap-8 overflow-hidden rounded-[40px] bg-accent px-7 py-14 text-accent-ink sm:px-16 sm:py-[72px]">
          <div aria-hidden="true" className="absolute inset-0 bg-[repeating-linear-gradient(135deg,rgba(23,8,0,0.12)_0_1px,transparent_1px_7px)]" />
          <h2 className="relative text-[clamp(4rem,13vw,9.5rem)] leading-[0.88] font-semibold tracking-[-0.036em]">
            See for
            <br />
            yourself.
          </h2>
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <p className="max-w-md text-lg leading-relaxed">Sign in, make a project and send one call from your app. It shows up within seconds.</p>
            <Suspense fallback={null}>
              <SignInButton tone="ink" />
            </Suspense>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 pt-6 pb-10 text-sm text-muted sm:px-10">
        <span>Tracewise — built by Krishna Kant Singh</span>
        <div className="flex flex-wrap items-center gap-5">
          <Link href="/docs" className="hover:text-text">Docs</Link>
          <a href={REPO} className="hover:text-text">GitHub</a>
          <Link href="/case-study" className="hover:text-text">Case study</Link>
          <Link href="/privacy" className="hover:text-text">Privacy</Link>
          <Link href="/terms" className="hover:text-text">Terms</Link>
          <ApiStatus compact />
        </div>
      </footer>
    </div>
  );
}
