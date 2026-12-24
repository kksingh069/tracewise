"use client";

// "/<project>/prompts/lab": paste a prompt → exact token counts, a shorter prompt,
// and which model to use. With "test" on, both prompts run on every model and
// a grader scores the answers without knowing which model wrote them.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  CircleAlert,
  Clock,
  Copy,
  CornerDownLeft,
  FlaskConical,
  History,
  KeyRound,
  Lightbulb,
  Scissors,
  Sparkles,
  Trophy,
  Wand2,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatMs, formatNumber, formatTime } from "@/lib/utils";
import { estimateTokens, modelTier, per1k, quickTips, shortModel } from "@/lib/prompts";
import { can, useProject } from "../ProjectShell";
import { ErrorNote } from "../brand";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardDescription, CardTitle } from "../ui/card";
import { Textarea, Toggle } from "../ui/controls";
import { Skeleton } from "../ui/skeleton";
import PromptsNav from "./PromptsNav";

const EXAMPLE =
  "Hi! Could you please kindly help me out? I would like you to write a plan for me so that I can learn SQL. I'm a frontend developer and I know JavaScript well. Please make the plan really good and detailed and useful, thank you so much!";

// What one call would cost, from token counts and the price list.
const estimate = (price, tokensIn, tokensOut) => (price ? (tokensIn * price.input + tokensOut * price.output) / 1_000_000 : null);

function useCopy() {
  const [copied, setCopied] = useState(null);
  return [
    copied,
    async (text, which) => {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied(null), 1500);
    },
  ];
}

// While the request runs: the steps it goes through, lit one after another.
function Working({ test, models }) {
  const steps = test
    ? ["Counting tokens on each model", "Writing a shorter prompt", `Running both prompts on ${models} models`, "Scoring the answers blind"]
    : ["Counting tokens on each model", "Writing a shorter prompt", "Choosing a model"];
  const at = test ? [0, 1200, 4500, 14000] : [0, 1200, 4500];
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const t = setInterval(() => setElapsed(Date.now() - started), 200);
    return () => clearInterval(t);
  }, []);
  const current = at.filter((ms) => elapsed >= ms).length - 1;
  return (
    <Card className="tw-fade-in gap-4" aria-live="polite">
      <div className="flex items-center gap-3">
        <span className="relative flex size-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
          <FlaskConical className="size-5" aria-hidden="true" />
          <span className="tw-live absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-accent" aria-hidden="true" />
        </span>
        <div>
          <CardTitle>Working on it…</CardTitle>
          <CardDescription className="mt-1">{test ? "Testing takes 10–30 seconds." : "A few seconds."} {Math.floor(elapsed / 1000)}s so far.</CardDescription>
        </div>
      </div>
      <ol className="flex flex-col gap-2.5">
        {steps.map((s, i) => (
          <li key={s} className={cn("flex items-center gap-3 text-sm transition-colors", i <= current ? "text-text" : "text-muted/60")}>
            <span
              className={cn(
                "flex size-6 flex-none items-center justify-center rounded-full border text-xs transition",
                i < current ? "border-transparent bg-accent text-accent-ink" : i === current ? "tw-pending border-accent text-accent" : "border-line",
              )}
            >
              {i < current ? <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> : i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Pick({ result }) {
  const { pick, tested } = result;
  if (!pick) return null;
  const shorter = pick.variant === "shorter";
  return (
    <Card className="tw-rise relative gap-4 overflow-hidden border-accent/50" style={{ animationDelay: "0.05s" }}>
      <div className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-accent/25 blur-3xl" aria-hidden="true" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-2 text-xs font-medium tracking-wider text-accent uppercase">
            <Trophy className="size-4" aria-hidden="true" /> {tested ? "Best value, tested" : "Suggested, not tested yet"}
          </span>
          <p className="mt-3 text-[clamp(1.8rem,5vw,2.6rem)] leading-none font-semibold tracking-[-0.024em]">{shortModel(pick.model)}</p>
          <p className="mt-2 font-mono text-xs text-muted">{pick.model}</p>
          <p className="mt-3 text-sm">
            with the <strong className="font-medium">{shorter ? "shorter prompt" : "original prompt"}</strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tested && pick.score != null && <BigStat label="Score" value={`${pick.score}/10`} />}
          <BigStat label="Per 1,000 calls" value={per1k(pick.costUsd)} hint={tested ? "measured" : "estimate"} />
          {pick.savedPct > 0 && <BigStat label="Cheaper than the priciest" value={`${pick.savedPct}%`} accent />}
        </div>
      </div>
      <p className="relative max-w-2xl text-sm text-muted">{pick.reason}</p>
    </Card>
  );
}

function BigStat({ label, value, hint, accent }) {
  return (
    <div className={cn("flex min-w-28 flex-col gap-1 rounded-2xl border px-4 py-3", accent ? "border-transparent bg-accent text-accent-ink" : "border-line bg-card-2/70")}>
      <span className={cn("text-[11px]", accent ? "text-accent-ink/70" : "text-muted")}>{label}</span>
      <span className="font-mono text-xl font-semibold tabular-nums">{value}</span>
      {hint && <span className={cn("text-[10px]", accent ? "text-accent-ink/70" : "text-muted")}>{hint}</span>}
    </div>
  );
}

function Shorter({ result, onUse }) {
  const [copied, copy] = useCopy();
  const first = result.models[0];
  const before = result.original.tokens[first];
  if (!result.shorter) {
    return (
      <Card className="tw-rise flex-row items-center gap-3" style={{ animationDelay: "0.12s" }}>
        <Scissors className="size-5 flex-none text-muted" aria-hidden="true" />
        <p className="text-sm text-muted">
          {result.rewriteError
            ? `Couldn't write a shorter version this time (${result.rewriteError}).`
            : `Your prompt is already tight: ${formatNumber(before)} tokens. Nothing worth cutting.`}
        </p>
      </Card>
    );
  }
  const after = result.shorter.tokens[first];
  return (
    <Card className="tw-rise gap-4" style={{ animationDelay: "0.12s" }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Scissors className="size-5 text-accent" aria-hidden="true" /> Shorter prompt
          </CardTitle>
          <CardDescription>Same request, fewer tokens. {result.tested ? "The scores below show whether answers stayed as good." : "Turn on testing to check the answers stay as good."}</CardDescription>
        </div>
        <span className="rounded-full bg-ok/15 px-3 py-1 font-mono text-sm font-semibold text-ok-text">−{result.shorter.savedPct}% tokens</span>
      </div>
      <div className="flex flex-col gap-2">
        <TokenBar label="Before" n={before} max={before} />
        <TokenBar label="After" n={after} max={before} accent />
      </div>
      {result.shorter.changes.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {result.shorter.changes.map((c, i) => (
            <li key={c} className="tw-rise rounded-full border border-line bg-card-2 px-3 py-1 text-xs" style={{ animationDelay: `${0.2 + i * 0.05}s` }}>
              {c}
            </li>
          ))}
        </ul>
      )}
      <pre className="rounded-2xl border border-accent/30 bg-card-2 p-4 font-mono text-[13px] leading-relaxed break-words whitespace-pre-wrap">{result.shorter.prompt}</pre>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => copy(result.shorter.prompt, "short")}>
          {copied === "short" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {copied === "short" ? "Copied" : "Copy"}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onUse(result.shorter.prompt)}>
          <CornerDownLeft aria-hidden="true" /> Put it in the box
        </Button>
      </div>
    </Card>
  );
}

function TokenBar({ label, n, max, accent }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-14 flex-none text-xs text-muted">{label}</span>
      <span className="h-7 flex-1 overflow-hidden rounded-full bg-card-2">
        <span
          className={cn("tw-grow-x flex h-full items-center justify-end rounded-full px-3 font-mono text-xs font-semibold", accent ? "bg-accent text-accent-ink" : "bg-muted/30")}
          style={{ width: `${Math.max(14, (n / max) * 100)}%` }}
        >
          {formatNumber(n)}
        </span>
      </span>
    </div>
  );
}

function Models({ result }) {
  const [open, setOpen] = useState(null);
  const { models, prices, tested, pick } = result;
  return (
    <Card className="tw-rise gap-4" style={{ animationDelay: "0.18s" }}>
      <div>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-5 text-accent" aria-hidden="true" /> Every model
        </CardTitle>
        <CardDescription>
          {tested
            ? "Real answers, scored 1–10 by a grader that didn't know which model wrote what. Cost is per 1,000 calls like this one."
            : `Estimated with ~${result.expectedOutTokens} answer tokens (a ${result.task.answerLength} answer). Turn on testing for real numbers.`}
        </CardDescription>
      </div>
      <ul className="flex flex-col gap-3">
        {models.map((m, mi) => {
          const price = prices[m];
          const rows = tested
            ? result.results.filter((r) => r.model === m)
            : [
                { variant: "original", tokensIn: result.original.tokens[m], costUsd: estimate(price, result.original.tokens[m], result.expectedOutTokens) },
                ...(result.shorter ? [{ variant: "shorter", tokensIn: result.shorter.tokens[m], costUsd: estimate(price, result.shorter.tokens[m], result.expectedOutTokens) }] : []),
              ];
          return (
            <li key={m} className={cn("tw-rise rounded-2xl border p-4", pick?.model === m ? "border-accent/50 bg-accent/5" : "border-line bg-card-2/40")} style={{ animationDelay: `${0.22 + mi * 0.06}s` }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{shortModel(m)}</span>
                  <Badge variant="outline">{modelTier(models, m)}</Badge>
                  {pick?.model === m && (
                    <Badge variant="warning">
                      <Trophy aria-hidden="true" /> pick
                    </Badge>
                  )}
                </div>
                <span className="font-mono text-[11px] text-muted">{price ? `$${price.input} in · $${price.output} out per 1M tokens` : "no price in the list"}</span>
              </div>
              <div className="mt-3 flex flex-col gap-2">
                {rows.map((r) => {
                  const key = `${m}|${r.variant}`;
                  const isPick = pick?.model === m && pick?.variant === r.variant;
                  return (
                    <div key={key} className="rounded-xl bg-card/60">
                      <div className="grid grid-cols-2 items-center gap-x-4 gap-y-2 p-3 text-xs sm:grid-cols-[7rem_1fr_auto_auto_auto_auto]">
                        <span className={cn("font-medium", isPick && "text-accent")}>{r.variant === "shorter" ? "Shorter prompt" : "Original"}</span>
                        {tested ? (
                          r.ok ? (
                            <Score value={r.score} reason={r.scoreReason} />
                          ) : (
                            <span className="col-span-2 flex items-center gap-1.5 text-bad-text sm:col-span-1">
                              <CircleAlert className="size-3.5" aria-hidden="true" /> {r.error}
                            </span>
                          )
                        ) : (
                          <span className="text-muted">estimate</span>
                        )}
                        <Mini label="in" value={formatNumber(r.tokensIn)} />
                        {tested && <Mini label="out" value={formatNumber(r.tokensOut)} />}
                        {tested && <Mini label="time" value={formatMs(r.latencyMs)} />}
                        <Mini label="per 1k" value={per1k(r.costUsd)} strong={isPick} />
                      </div>
                      {tested && r.ok && (
                        <>
                          <button
                            type="button"
                            onClick={() => setOpen(open === key ? null : key)}
                            aria-expanded={open === key}
                            className="flex w-full items-center gap-1.5 border-t border-line/60 px-3 py-2 text-left text-xs text-muted transition hover:text-text"
                          >
                            <ChevronDown className={cn("size-3.5 transition-transform", open === key && "rotate-180")} aria-hidden="true" />
                            {open === key ? "Hide answer" : "See answer"}
                          </button>
                          {open === key && (
                            <pre className="tw-fade-in max-h-80 overflow-auto border-t border-line/60 p-3 font-mono text-[12px] leading-relaxed break-words whitespace-pre-wrap">{r.text}</pre>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
      {result.judgeError && <p className="text-xs text-bad-text">Scoring failed this time ({result.judgeError}), so the pick uses cost only.</p>}
    </Card>
  );
}

function Score({ value, reason }) {
  if (value == null) return <span className="text-muted">not scored</span>;
  const tone = value >= 8 ? "bg-ok" : value >= 6 ? "bg-accent" : "bg-bad";
  return (
    <span className="col-span-2 flex min-w-0 items-center gap-2 sm:col-span-1" title={reason || undefined}>
      <span className="h-2 w-20 flex-none overflow-hidden rounded-full bg-card-2">
        <span className={cn("tw-grow-x block h-full rounded-full", tone)} style={{ width: `${value * 10}%` }} />
      </span>
      <span className="font-mono font-semibold tabular-nums">{value}/10</span>
      {reason && <span className="truncate text-muted">{reason}</span>}
    </span>
  );
}

function Mini({ label, value, strong }) {
  return (
    <span className="flex flex-col sm:items-end">
      <span className="text-[10px] text-muted">{label}</span>
      <span className={cn("font-mono tabular-nums", strong && "font-semibold text-accent")}>{value}</span>
    </span>
  );
}

function Tips({ tips }) {
  if (!tips.length) return null;
  return (
    <ul className="flex flex-col gap-2">
      {tips.map((t, i) => (
        <li key={t.id} className="tw-rise flex gap-2.5 text-sm" style={{ animationDelay: `${i * 0.04}s` }}>
          <Lightbulb className="mt-0.5 size-4 flex-none text-accent" aria-hidden="true" />
          <span className="text-muted">{t.text}</span>
        </li>
      ))}
    </ul>
  );
}

function NotSetUp() {
  return (
    <Card className="tw-rise flex-row items-start gap-4 border-accent/40" style={{ animationDelay: "0.1s" }}>
      <KeyRound className="mt-0.5 size-5 flex-none text-accent" aria-hidden="true" />
      <div className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">The Lab isn&apos;t switched on for this server yet</span>
        <span className="text-muted">
          It needs a free Groq or Gemini API key in the Tracewise API&apos;s settings (<code className="font-mono">GROQ_API_KEY</code> or{" "}
          <code className="font-mono">GEMINI_API_KEY</code>). Until then you still get the
          token estimate and tips as you type.
        </span>
      </div>
    </Card>
  );
}

export default function LabScreen() {
  const { project } = useProject();
  const [info, setInfo] = useState(null);
  const [prompt, setPrompt] = useState("");
  const [picked, setPicked] = useState(null); // null = all models
  const [test, setTest] = useState(true);
  const [running, setRunning] = useState(false);
  const [run, setRun] = useState(null);
  const [error, setError] = useState("");
  const resultRef = useRef(null);
  const boxRef = useRef(null);

  const load = useCallback(() => api(`/v1/projects/${project.id}/lab`).then(setInfo), [project]);
  useEffect(() => {
    if (project) load().catch((e) => setError(e.message));
  }, [project, load]);

  const models = picked ?? info?.models ?? [];
  const toggleModel = (m) => {
    const now = new Set(models);
    if (now.has(m)) {
      if (now.size > 1) now.delete(m);
    } else now.add(m);
    setPicked(info.models.filter((x) => now.has(x)));
  };

  const canRun = can(project, "member");
  const tokens = estimateTokens(prompt);
  const tips = quickTips(prompt);
  const left = info ? Math.max(0, info.limitPerDay - info.usedToday) : 0;

  async function analyse() {
    setError("");
    setRunning(true);
    setRun(null);
    try {
      const res = await api(`/v1/projects/${project.id}/lab`, { method: "POST", body: { prompt, test, models } });
      setRun(res.run);
      load();
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  }

  async function openRun(id) {
    setError("");
    try {
      const res = await api(`/v1/projects/${project.id}/lab/${id}`);
      setRun(res.run);
      setPrompt(res.run.prompt);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setError(e.message);
    }
  }

  function putInBox(text) {
    setPrompt(text);
    boxRef.current?.focus();
    boxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  if (!project || !info) {
    return (
      <section className="flex flex-col gap-5">
        <PromptsNav title="Prompt Lab" />
        <Skeleton className="h-72 rounded-3xl" />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5">
      <PromptsNav title="Prompt Lab" subtitle="Paste a prompt. See its token count, a shorter version, and which model gives a good answer for the least money." />

      {!info.enabled && <NotSetUp />}

      <Card className="tw-rise gap-4" style={{ animationDelay: "0.1s" }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="lab-prompt" className="text-sm font-medium">
            Your prompt
          </label>
          <span className="flex items-center gap-3 text-xs text-muted">
            <span>
              ≈ <strong className="font-mono text-text tabular-nums">{formatNumber(tokens)}</strong> tokens
            </span>
            <span className="font-mono tabular-nums">{formatNumber(prompt.length)} / 8,000</span>
          </span>
        </div>
        <Textarea
          id="lab-prompt"
          ref={boxRef}
          rows={7}
          maxLength={8000}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="e.g. Write a 4-week plan for a frontend developer to learn SQL…"
        />
        {!prompt && (
          <button type="button" onClick={() => setPrompt(EXAMPLE)} className="-mt-2 self-start text-xs text-accent underline-offset-4 hover:underline">
            Try an example
          </button>
        )}
        <Tips tips={tips} />

        <div className="flex flex-col gap-4 border-t border-line pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2">
            <span className="text-xs text-muted">Compare</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Models to compare">
              {info.models.map((m) => {
                const on = models.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleModel(m)}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium transition active:scale-95",
                      on ? "border-accent/60 bg-accent/10 text-text" : "border-line text-muted hover:text-text",
                    )}
                  >
                    <span className={cn("flex size-4 items-center justify-center rounded-full border transition", on ? "border-transparent bg-accent text-accent-ink" : "border-line")}>
                      {on && <Check className="size-3" strokeWidth={3} aria-hidden="true" />}
                    </span>
                    {shortModel(m)}
                    <span className="text-muted">· {modelTier(info.models, m)}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-3 text-sm">
              <Toggle checked={test} onChange={setTest} label="Test with real answers" />
              <span className="flex flex-col">
                <span>Test with real answers</span>
                <span className="text-xs text-muted">{test ? `${models.length * 2 + 2} model calls` : "2 model calls, estimates only"}</span>
              </span>
            </label>
            <Button size="lg" onClick={analyse} disabled={!info.enabled || !canRun || !prompt.trim() || running || left === 0}>
              <Wand2 aria-hidden="true" /> {test ? "Analyse & test" : "Analyse"}
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted">
          {!canRun ? "Viewers can look at past runs; members and owners can run the Lab. " : ""}
          {left} of {info.limitPerDay} runs left today for this project. Prompts are sent to Google and Groq to count and answer; don&apos;t paste secrets or personal data.
        </p>
      </Card>

      <ErrorNote>{error}</ErrorNote>

      <div ref={resultRef} className="flex scroll-mt-6 flex-col gap-5">
        {running && <Working test={test} models={models.length} />}
        {run && !running && (
          <>
            <Pick result={run.result} />
            <Shorter result={run.result} onUse={putInBox} />
            <Models result={run.result} />
          </>
        )}
      </div>

      {info.runs.length > 0 && (
        <Card className="tw-rise gap-3" style={{ animationDelay: "0.2s" }}>
          <CardTitle className="flex items-center gap-2">
            <History className="size-5 text-accent" aria-hidden="true" /> Recent runs
          </CardTitle>
          <ul className="flex flex-col">
            {info.runs.map((r) => (
              <li key={r.id} className="border-t border-line first:border-t-0">
                <button
                  type="button"
                  onClick={() => openRun(r.id)}
                  className={cn("flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-2 py-3 text-left transition hover:bg-card-2/60", run?.id === r.id && "bg-card-2/60")}
                >
                  <span className="min-w-0 basis-full truncate text-sm sm:flex-1 sm:basis-auto">{r.prompt}</span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    {r.pick?.model && <Badge variant={r.tested ? "warning" : "outline"}>{shortModel(r.pick.model)}</Badge>}
                    {r.saved_pct > 0 && <span className="text-ok-text">−{r.saved_pct}%</span>}
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" aria-hidden="true" />
                      {formatTime(r.created_at)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
