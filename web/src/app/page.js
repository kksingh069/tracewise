import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Bell, KeyRound, Rows3, ShieldCheck, Sparkles, Users } from "lucide-react";
import { Brand, GitHubIcon } from "@/components/brand";
import SignInButton from "@/components/SignInButton";
import SignInNotice from "@/components/SignInNotice";
import ThemeToggle from "@/components/ThemeToggle";
import ApiStatus from "@/components/ApiStatus";

// The public home page, from the design ("Landing" screen).
// Everything here describes what Tracewise really does today.

const REPO = "https://github.com/kksingh069/tracewise";
const WORKS_WITH = ["Gemini", "Groq", "OpenAI", "Anthropic", "Ollama", "LangChain", "LangGraph", "Next.js", "Express", "Any HTTP client"];

const STEPS = [
  { Icon: KeyRound, title: "Create a project", body: "Sign in, name it after your app, and copy its API key. It's shown once and stored hashed." },
  { Icon: Rows3, title: "Wrap your AI calls", body: "Add the SDK and wrap each model you try. Fallbacks, tokens and errors are recorded for you." },
  { Icon: Sparkles, title: "Watch it arrive", body: "The first trace appears in seconds. Then set alerts, invite your team and export what you need." },
];

const NUMBERS = [
  { n: "₹0", t: "Runs entirely on free tiers: Neon Postgres, Vercel and free model APIs." },
  { n: "3", t: "Steps from sign-up to your first trace. No proxy, and your model keys stay yours." },
  { n: "100%", t: "Open source. Read every line, or run it on your own servers." },
];

function Word({ children, delay, pill = false }) {
  return (
    <span className={pill ? "tw-word tw-word-pill" : "tw-word"} style={{ animationDelay: `${delay}s` }}>
      {children}
    </span>
  );
}

// A static picture of the dashboard (made with HTML, not a screenshot), clearly labelled as an example.
function ProductShot() {
  return (
    <div className="tw-rise relative mx-auto mt-16 max-w-5xl" style={{ animationDelay: "0.9s" }}>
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
              <span className="font-mono text-5xl font-medium tracking-[-0.03em]">1,284</span>
              <span aria-hidden="true" className="flex gap-[3px]">
                {Array.from({ length: 30 }, (_, i) => (
                  <span key={i} className="tw-fade-in h-[18px] flex-1 rounded-sm" style={{ background: i < 28 ? "var(--yellow)" : "var(--line)", animationDelay: `${1.1 + i * 0.02}s` }} />
                ))}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3.5">
              <div className="tw-edge flex flex-col gap-2 rounded-2xl border border-line bg-card-2 p-4">
                <span className="text-[13px] text-muted">p95</span>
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
      <div className="tw-float tw-edge absolute -top-9 right-2 hidden rotate-3 items-center gap-3 rounded-2xl border border-line bg-card p-3.5 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.6)] sm:flex md:-right-10" style={{ animationDelay: "-3s" }}>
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
          <Link href="/docs#teams" className="tw-rise tw-edge inline-flex items-center gap-2.5 rounded-full border border-line bg-card py-2 pr-4 pl-2.5 text-[13px]">
            <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-ink">NEW</span>
            Teams, alerts and budgets are here <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
          <h1 className="max-w-6xl text-[clamp(3.25rem,10vw,8rem)] leading-[0.92] font-semibold tracking-[-0.055em]">
            <Word delay={0.05}>Every</Word> <Word delay={0.12}>AI</Word> <Word delay={0.19}>call,</Word>
            <br />
            <Word delay={0.3}>in</Word> <Word delay={0.42} pill>plain</Word> <Word delay={0.54}>sight.</Word>
          </h1>
          <p className="tw-rise max-w-2xl text-lg leading-relaxed text-pretty text-muted sm:text-xl" style={{ animationDelay: "0.6s" }}>
            Tracewise records each prompt, response, model, latency and cost, so you can find slow calls, catch silent failures and
            see every fallback between models before your users notice.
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
            <h2 className="max-w-3xl text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.98] font-semibold tracking-[-0.045em]">Stop guessing what your model did.</h2>
          </div>
          <p className="max-w-sm text-[17px] leading-relaxed text-muted">Built for apps that run on free tiers and fall back between models, where most failures are quiet.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-12">
          <div className="tw-reveal tw-edge tw-sheen flex flex-col gap-6 rounded-[28px] border border-line bg-card p-7 md:col-span-7 sm:p-8">
            <div className="flex flex-col gap-2">
              <span className="font-mono text-[13px] tracking-[0.08em] text-accent uppercase">Fallbacks</span>
              <h3 className="text-[28px] font-semibold tracking-[-0.02em]">See every retry, not just the answer.</h3>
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
                <span className="rounded-full bg-bad/15 px-3 py-1.5 font-mono text-xs text-bad-text">429 · quota used up</span>
                <span className="rounded-full bg-ok/15 px-3 py-1.5 font-mono text-xs text-ok-text">200 · answered</span>
              </div>
            </div>
          </div>

          <div className="tw-reveal tw-edge flex flex-col gap-5 rounded-[28px] bg-pill p-7 text-pill-ink md:col-span-5 sm:p-8">
            <span className="font-mono text-[13px] tracking-[0.08em] uppercase opacity-60">Alerts</span>
            <span className="text-[clamp(4rem,9vw,7.5rem)] leading-[0.9] font-medium tracking-[-0.05em]">
              5<span className="text-[0.35em] opacity-50">%</span>
            </span>
            <span className="text-[15px] opacity-70">Error rate, p95, fallbacks or cost over a limit you choose. Notified once in Slack or Discord when it breaks, and once when it&apos;s fixed.</span>
          </div>

          <div id="how" className="tw-reveal tw-edge tw-sheen flex scroll-mt-10 flex-col gap-5 rounded-[28px] border border-line bg-card p-7 md:col-span-5 sm:p-8">
            <div className="flex flex-col gap-2">
              <span className="font-mono text-[13px] tracking-[0.08em] text-accent uppercase">Setup</span>
              <h3 className="text-[28px] font-semibold tracking-[-0.02em]">A few lines. Any model.</h3>
            </div>
            <pre className="tw-edge overflow-hidden rounded-2xl border border-line bg-card-2 p-5 font-mono text-[12.5px] leading-7 break-words whitespace-pre-wrap">{CODE}</pre>
            <Link href="/docs" className="group inline-flex w-fit items-center gap-1.5 text-sm text-accent">
              Read the docs <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </div>

          <div className="tw-reveal tw-edge tw-sheen grid gap-4 rounded-[28px] border border-line bg-card p-7 sm:grid-cols-2 md:col-span-7 sm:p-8">
            {[
              [Users, "Teams & roles", "Owner, member, viewer. Single-use invite links and a full activity log."],
              [ShieldCheck, "Private by default", "Emails, phone numbers and keys are masked before they leave your app."],
              [Rows3, "Users & sessions", "Who calls the AI most, who hits errors, and what each user costs."],
              [ArrowUpRight, "Filters & CSV", "Model, user, prompt version, tag, speed and dates — then export."],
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

      {/* How it works */}
      <section className="mx-auto max-w-7xl px-5 pt-28 sm:px-10">
        <span className="tw-reveal font-mono text-[13px] tracking-[0.08em] text-muted uppercase">02 — How it works</span>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ Icon, title, body }, i) => (
            <li key={title} className="tw-reveal tw-edge tw-sheen flex flex-col gap-4 rounded-[28px] border border-line bg-card p-7">
              <span className="flex items-center justify-between">
                <span className="flex size-11 items-center justify-center rounded-full bg-accent/15 text-accent">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="font-mono text-sm text-muted">0{i + 1}</span>
              </span>
              <span className="text-xl font-semibold tracking-[-0.02em]">{title}</span>
              <span className="text-sm leading-relaxed text-muted">{body}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Numbers */}
      <section className="tw-reveal mx-auto max-w-7xl px-5 pt-28 sm:px-10">
        <span className="font-mono text-[13px] tracking-[0.08em] text-muted uppercase">03 — Why it&apos;s different</span>
        <div className="mt-8 grid border-t border-line md:grid-cols-3">
          {NUMBERS.map((x) => (
            <div key={x.n} className="flex flex-col gap-3.5 border-line py-9 md:border-r md:px-8 md:first:pl-0 md:last:border-r-0">
              <span className="font-mono text-7xl leading-none font-medium tracking-[-0.05em] sm:text-[88px]">{x.n}</span>
              <span className="max-w-xs text-base leading-relaxed text-muted">{x.t}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Final call to action */}
      <section className="tw-reveal mx-auto max-w-7xl px-5 pt-28 pb-10 sm:px-10">
        <div className="tw-edge tw-on-accent relative flex flex-col gap-8 overflow-hidden rounded-[40px] bg-accent px-7 py-14 text-accent-ink sm:px-16 sm:py-[72px]">
          <div aria-hidden="true" className="absolute inset-0 bg-[repeating-linear-gradient(135deg,rgba(23,8,0,0.12)_0_1px,transparent_1px_7px)]" />
          <h2 className="relative text-[clamp(4rem,13vw,9.5rem)] leading-[0.88] font-semibold tracking-[-0.06em]">
            Start
            <br />
            tracing.
          </h2>
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <p className="max-w-md text-lg leading-relaxed">Sign in, create a project, and your first trace shows up in under a minute.</p>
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
          <ApiStatus compact />
        </div>
      </footer>
    </div>
  );
}
