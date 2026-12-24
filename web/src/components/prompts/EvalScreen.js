"use client";

// "/<project>/prompts/evals/<id>" (or ".../new"): build an eval, run it, read the results.
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  CircleAlert,
  Clock,
  FlaskConical,
  Gavel,
  Play,
  Plus,
  Save,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import Link from "next/link";
import { api } from "@/lib/api";
import { cn, formatMs, formatNumber, formatTime } from "@/lib/utils";
import { modelTier, per1k, shortModel } from "@/lib/prompts";
import { can, useProject } from "../ProjectShell";
import ConfirmButton from "../ConfirmButton";
import { ErrorNote } from "../brand";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardDescription, CardTitle } from "../ui/card";
import { Textarea } from "../ui/controls";
import { Input, Label } from "../ui/input";
import { Skeleton } from "../ui/skeleton";
import { PassBar, winner } from "./EvalsScreen";

const RULES = {
  json: { label: "Is valid JSON", needs: null },
  contains: { label: "Contains", needs: "text", placeholder: "steps" },
  not_contains: { label: "Doesn't contain", needs: "text", placeholder: "As an AI" },
  max_words: { label: "At most … words", needs: "number", placeholder: "200" },
  min_words: { label: "At least … words", needs: "number", placeholder: "20" },
  judge: { label: "AI judge: answer …", needs: "text", placeholder: "gives practical, specific steps" },
};

const BLANK = {
  name: "",
  variants: [{ label: "v1", template: "" }],
  cases: [{ input: "" }],
  checks: [],
};

const EXAMPLE = {
  name: "Learning plan",
  variants: [
    { label: "v1", template: "Please write me a really good and detailed plan to learn {{input}}, thank you!" },
    { label: "v2", template: 'Plan 4 weeks to learn {{input}} for a frontend developer. Reply as JSON: {"weeks":[{"week":1,"goals":["..."]}]}. Under 150 words.' },
  ],
  cases: [{ input: "SQL" }, { input: "Docker" }, { input: "system design" }],
  checks: [
    { type: "json", value: null },
    { type: "contains", value: "week" },
    { type: "max_words", value: 200 },
    { type: "judge", value: "gives practical, specific weekly goals" },
  ],
};

const ruleText = (c) =>
  ({
    json: () => "valid JSON",
    contains: () => `has “${c.value}”`,
    not_contains: () => `no “${c.value}”`,
    max_words: () => `≤ ${c.value} words`,
    min_words: () => `≥ ${c.value} words`,
    judge: () => `judge: ${c.value}`,
  })[c.type]();

function Section({ n, title, hint, children, delay }) {
  return (
    <Card className="tw-rise gap-4" style={{ animationDelay: delay }}>
      <div className="flex items-start gap-3">
        <span className="flex size-7 flex-none items-center justify-center rounded-full bg-accent/15 font-mono text-xs font-semibold text-accent">{n}</span>
        <div>
          <CardTitle>{title}</CardTitle>
          {hint && <CardDescription className="mt-1.5">{hint}</CardDescription>}
        </div>
      </div>
      {children}
    </Card>
  );
}

function Running({ calls }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <Card className="tw-fade-in flex-row items-center gap-4" aria-live="polite">
      <span className="tw-pending flex size-10 flex-none items-center justify-center rounded-2xl bg-accent/15 text-accent">
        <FlaskConical className="size-5" aria-hidden="true" />
      </span>
      <div className="flex-1">
        <p className="font-medium">Running {calls} answers and checking each one…</p>
        <p className="text-sm text-muted">Usually 15–45 seconds. {s}s so far.</p>
      </div>
    </Card>
  );
}

function Results({ run, set }) {
  const [open, setOpen] = useState(null);
  const best = winner(run.summary);
  const ranked = [...run.summary].sort((a, b) => b.passed / b.total - a.passed / a.total || (a.costUsd ?? 0) - (b.costUsd ?? 0));
  const cases = set.cases;
  return (
    <>
      <Card className="tw-rise gap-4" style={{ animationDelay: "0.05s" }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="size-5 text-accent" aria-hidden="true" /> Scoreboard
            </CardTitle>
            <CardDescription>
              Run {formatTime(run.created_at)}
              {run.created_by ? ` by @${run.created_by}` : ""}. An answer passes only if it passes every rule.
            </CardDescription>
          </div>
          {best && (
            <span className="rounded-full bg-accent px-3 py-1 text-sm font-semibold text-accent-ink">
              {best.variant} on {shortModel(best.model)} wins
            </span>
          )}
        </div>
        <ol className="flex flex-col gap-2">
          {ranked.map((r, i) => {
            const cost = r.costUsd != null && r.total - r.failedCalls > 0 ? r.costUsd / (r.total - r.failedCalls) : null;
            return (
              <li
                key={`${r.variant}|${r.model}`}
                className={cn(
                  "tw-rise grid grid-cols-[1.5rem_1fr] items-center gap-x-3 gap-y-2 rounded-2xl border p-3 text-sm sm:grid-cols-[1.5rem_minmax(0,1fr)_auto_auto_auto_auto]",
                  r === best ? "border-accent/50 bg-accent/5" : "border-line bg-card-2/40",
                )}
                style={{ animationDelay: `${0.1 + i * 0.05}s` }}
              >
                <span className={cn("font-mono text-xs", r === best ? "text-accent" : "text-muted")}>#{i + 1}</span>
                <span className="min-w-0">
                  <strong className="font-medium">{r.variant}</strong> <span className="text-muted">on</span> {shortModel(r.model)}
                  {r.failedCalls > 0 && <span className="ml-2 text-xs text-bad-text">{r.failedCalls} call failed</span>}
                </span>
                <PassBar passed={r.passed} total={r.total} className="col-start-2 sm:col-start-auto" />
                <span className="col-start-2 flex gap-4 text-xs text-muted sm:col-start-auto sm:contents">
                  <span className="sm:w-24 sm:text-right">
                    <span className="font-mono text-text">{formatNumber(r.avgTokensIn)}</span> in · <span className="font-mono text-text">{formatNumber(r.avgTokensOut)}</span> out
                  </span>
                  <span className="font-mono sm:w-14 sm:text-right">{formatMs(r.avgMs)}</span>
                  <span className="font-mono sm:w-20 sm:text-right">{per1k(cost)}/1k</span>
                </span>
              </li>
            );
          })}
        </ol>
        {run.judgeError && <p className="text-xs text-bad-text">The AI judge failed this time ({run.judgeError}); its rule counted as failed.</p>}
      </Card>

      {cases.map((c, ci) => {
        const answers = run.results.filter((r) => r.caseIndex === ci);
        const perVersion = run.models.length;
        return (
          <Card key={ci} className="tw-rise gap-3" style={{ animationDelay: `${0.12 + ci * 0.05}s` }}>
            <div>
              <span className="text-xs text-muted">Input {ci + 1}</span>
              <p className="mt-1 font-mono text-sm break-words">{c.input}</p>
            </div>
            <ul
              className={cn("grid gap-2", set.variants.length > 1 && "lg:grid-flow-col lg:grid-cols-2 lg:[grid-template-rows:repeat(var(--rows),auto)]")}
              style={{ "--rows": perVersion }}
            >
              {answers.map((a) => {
                const key = `${ci}|${a.variant}|${a.model}`;
                return (
                  <li key={key} className={cn("flex flex-col rounded-2xl border", a.pass ? "border-ok/40 bg-ok/5" : "border-line bg-card-2/40")}>
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                      <span className="text-sm">
                        <strong className="font-medium">{a.variant}</strong> · {shortModel(a.model)}
                      </span>
                      <Badge variant={a.pass ? "success" : "destructive"}>
                        {a.pass ? <Check aria-hidden="true" /> : <X aria-hidden="true" />} {a.pass ? "Pass" : "Fail"}
                      </Badge>
                    </div>
                    {a.ok ? (
                      <ul className="flex flex-wrap gap-1.5 px-3 pb-3">
                        {a.checks.map((ch, i) => (
                          <li
                            key={i}
                            title={ch.reason || undefined}
                            className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]", ch.pass ? "bg-ok/15 text-ok-text" : "bg-bad/15 text-bad-text")}
                          >
                            {ch.pass ? <Check className="size-3" aria-hidden="true" /> : <X className="size-3" aria-hidden="true" />}
                            {ch.type === "judge" ? `judge ${ch.score ?? "–"}/10` : ruleText(ch)}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="flex items-center gap-1.5 px-3 pb-3 text-xs text-bad-text">
                        <CircleAlert className="size-3.5" aria-hidden="true" /> {a.error}
                      </p>
                    )}
                    {a.ok && (
                      <>
                        <button
                          type="button"
                          onClick={() => setOpen(open === key ? null : key)}
                          aria-expanded={open === key}
                          className="flex items-center gap-1.5 border-t border-line/60 px-3 py-2 text-left text-xs text-muted transition hover:text-text"
                        >
                          <ChevronDown className={cn("size-3.5 transition-transform", open === key && "rotate-180")} aria-hidden="true" />
                          {open === key ? "Hide answer" : "See answer"} · {formatNumber(a.tokensOut)} tokens · {formatMs(a.latencyMs)}
                        </button>
                        {open === key && (
                          <pre className="tw-fade-in max-h-72 overflow-auto border-t border-line/60 p-3 font-mono text-[12px] leading-relaxed break-words whitespace-pre-wrap">{a.text}</pre>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </>
  );
}

export default function EvalScreen() {
  const router = useRouter();
  const params = useParams();
  const search = useSearchParams();
  const { project } = useProject();
  const isNew = params.setId === "new";
  const [meta, setMeta] = useState(null); // models, limits, enabled
  const [saved, setSaved] = useState(null); // the set as stored
  const [draft, setDraft] = useState(null);
  const [runs, setRuns] = useState([]);
  const [run, setRun] = useState(null);
  const [models, setModels] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  const base = project ? `/${project.slug}/prompts/evals` : "";
  const canEdit = can(project, "member");

  const loadSet = useCallback(
    async (id) => {
      const d = await api(`/v1/projects/${project.id}/evals/${id}`);
      setSaved(d.set);
      setDraft(d.set);
      setRuns(d.runs);
      return d;
    },
    [project],
  );

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    (async () => {
      try {
        const m = await api(`/v1/projects/${project.id}/evals`);
        if (cancelled) return;
        setMeta(m);
        if (isNew) setDraft(structuredClone(search.get("example") ? EXAMPLE : BLANK));
        else {
          const d = await loadSet(params.setId);
          if (!cancelled && d.runs[0]) setRun(await api(`/v1/projects/${project.id}/eval-runs/${d.runs[0].id}`).then((r) => r.run));
        }
      } catch (e) {
        if (!cancelled) setError(e.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [project, isNew, params.setId, search, loadSet]);

  if (!project || !meta || !draft) {
    return (
      <section className="flex flex-col gap-5">
        <ErrorNote>{error}</ErrorNote>
        {!error && <Skeleton className="h-96 rounded-3xl" />}
      </section>
    );
  }

  const L = meta.limits;
  const picked = models ?? meta.models;
  const dirty = isNew || JSON.stringify(strip(draft)) !== JSON.stringify(strip(saved));
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const setVariant = (i, patch) => set({ variants: draft.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)) });
  const setCase = (i, input) => set({ cases: draft.cases.map((c, j) => (j === i ? { input } : c)) });
  const setCheck = (i, patch) => set({ checks: draft.checks.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const missingInput = draft.variants.some((v) => v.template.trim() && !v.template.includes("{{input}}"));
  const ready =
    draft.name.trim() &&
    draft.variants.every((v) => v.label.trim() && v.template.trim().includes("{{input}}")) &&
    draft.cases.every((c) => c.input.trim()) &&
    draft.checks.every((c) => RULES[c.type].needs === null || String(c.value ?? "").trim());

  async function save() {
    setError("");
    try {
      const body = toBody(draft);
      if (isNew) {
        const { set: s } = await api(`/v1/projects/${project.id}/evals`, { method: "POST", body });
        router.replace(`${base}/${s.id}`);
      } else {
        const { set: s } = await api(`/v1/projects/${project.id}/evals/${saved.id}`, { method: "PUT", body });
        setSaved(s);
        setDraft(s);
      }
    } catch (e) {
      setError(e.message);
    }
  }

  async function remove() {
    try {
      await api(`/v1/projects/${project.id}/evals/${saved.id}`, { method: "DELETE" });
      router.replace(base);
    } catch (e) {
      setError(e.message);
    }
  }

  async function runNow() {
    setError("");
    setRunning(true);
    try {
      const { run: r } = await api(`/v1/projects/${project.id}/evals/${saved.id}/run`, { method: "POST", body: { models: picked } });
      setRun({ ...r, created_by: null });
      await loadSet(saved.id);
      setMeta(await api(`/v1/projects/${project.id}/evals`));
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  }

  async function openRun(id) {
    try {
      setRun((await api(`/v1/projects/${project.id}/eval-runs/${id}`)).run);
    } catch (e) {
      setError(e.message);
    }
  }

  const calls = saved ? saved.variants.length * saved.cases.length * picked.length : 0;
  const left = Math.max(0, L.runsPerDay - meta.usedToday);

  return (
    <section className="flex flex-col gap-5">
      <div className="tw-rise flex flex-col gap-3" style={{ animationDelay: "0.05s" }}>
        <Link href={base} className="inline-flex items-center gap-1.5 self-start text-sm text-muted transition hover:text-text">
          <ArrowLeft className="size-4" aria-hidden="true" /> All evals
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-3xl font-semibold tracking-[-0.024em] break-words">{isNew ? "New eval" : saved.name}</h1>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              {!isNew && (
                <ConfirmButton title={`Delete "${saved.name}"?`} description="Its past runs are deleted too." confirmLabel="Delete eval" onConfirm={remove}>
                  <Button variant="ghost">
                    <Trash2 aria-hidden="true" /> Delete
                  </Button>
                </ConfirmButton>
              )}
              <Button variant={dirty ? "default" : "secondary"} onClick={save} disabled={!ready || !dirty}>
                <Save aria-hidden="true" /> {isNew ? "Save eval" : dirty ? "Save changes" : "Saved"}
              </Button>
            </div>
          )}
        </div>
      </div>

      <ErrorNote>{error}</ErrorNote>

      <fieldset disabled={!canEdit} className="flex min-w-0 flex-col gap-5">
        <Section n="1" title="Name and prompt" hint="Put {{input}} where each test input should go. Add a second version to compare them." delay="0.08s">
          <div className="flex flex-col gap-2">
            <Label htmlFor="eval-name">Name</Label>
            <Input id="eval-name" value={draft.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} placeholder="Learning plan" />
          </div>
          <div className={cn("grid gap-4", draft.variants.length > 1 && "lg:grid-cols-2")}>
            {draft.variants.map((v, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-2xl border border-line bg-card-2/30 p-3">
                <div className="flex items-center gap-2">
                  <Input aria-label={`Name of prompt version ${i + 1}`} value={v.label} maxLength={20} onChange={(e) => setVariant(i, { label: e.target.value })} className="h-9 w-28 font-mono" />
                  <span className="flex-1 text-xs text-muted">prompt version</span>
                  {draft.variants.length > 1 && (
                    <Button variant="ghost" size="icon-sm" aria-label={`Remove ${v.label}`} onClick={() => set({ variants: draft.variants.filter((_, j) => j !== i) })}>
                      <X aria-hidden="true" />
                    </Button>
                  )}
                </div>
                <Textarea rows={5} maxLength={4000} value={v.template} onChange={(e) => setVariant(i, { template: e.target.value })} placeholder="Summarise this support ticket in 2 sentences: {{input}}" className="font-mono text-[13px]" aria-label={`Prompt for ${v.label}`} />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {draft.variants.length < L.variants && (
              <Button variant="outline" size="sm" onClick={() => set({ variants: [...draft.variants, { label: `v${draft.variants.length + 1}`, template: draft.variants[0].template }] })}>
                <Plus aria-hidden="true" /> Add a version to compare
              </Button>
            )}
            {missingInput && <span className="text-xs text-bad-text">Every version needs {"{{input}}"} in it.</span>}
          </div>
        </Section>

        <Section n="2" title="Test inputs" hint={`Up to ${L.cases}. Pick ones that are typical, plus one that's tricky.`} delay="0.12s">
          <ul className="flex flex-col gap-2">
            {draft.cases.map((c, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-5 flex-none text-right font-mono text-xs text-muted">{i + 1}</span>
                <Input maxLength={2000} value={c.input} onChange={(e) => setCase(i, e.target.value)} placeholder="e.g. SQL" aria-label={`Test input ${i + 1}`} />
                {draft.cases.length > 1 && (
                  <Button variant="ghost" size="icon" aria-label={`Remove input ${i + 1}`} onClick={() => set({ cases: draft.cases.filter((_, j) => j !== i) })}>
                    <X aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {draft.cases.length < L.cases && (
            <Button variant="outline" size="sm" className="self-start" onClick={() => set({ cases: [...draft.cases, { input: "" }] })}>
              <Plus aria-hidden="true" /> Add input
            </Button>
          )}
        </Section>

        <Section n="3" title="Pass rules" hint="Every answer is checked against all of them. The AI judge scores 1–10 and passes at 7 or more." delay="0.16s">
          {draft.checks.length > 0 && (
            <ul className="flex flex-col gap-2">
              {draft.checks.map((c, i) => {
                const rule = RULES[c.type];
                return (
                  <li key={i} className="tw-fade-in flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-card-2/30 p-2">
                    {c.type === "judge" ? <Gavel className="ml-2 size-4 text-accent" aria-hidden="true" /> : <Check className="ml-2 size-4 text-accent" aria-hidden="true" />}
                    <select
                      aria-label={`Rule ${i + 1} type`}
                      value={c.type}
                      onChange={(e) => setCheck(i, { type: e.target.value, value: RULES[e.target.value].needs === null ? null : "" })}
                      className="h-9 rounded-full border border-line bg-card-2 px-3 text-sm outline-none focus-visible:border-accent"
                    >
                      {Object.entries(RULES).map(([k, r]) => (
                        <option key={k} value={k}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                    {rule.needs && (
                      <Input
                        aria-label={`Rule ${i + 1} value`}
                        type={rule.needs === "number" ? "number" : "text"}
                        min={1}
                        value={c.value ?? ""}
                        placeholder={rule.placeholder}
                        onChange={(e) => setCheck(i, { value: rule.needs === "number" ? e.target.value : e.target.value })}
                        className="h-9 min-w-40 flex-1"
                      />
                    )}
                    <Button variant="ghost" size="icon-sm" aria-label={`Remove rule ${i + 1}`} onClick={() => set({ checks: draft.checks.filter((_, j) => j !== i) })} className="ml-auto">
                      <X aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          {draft.checks.length < L.checks && (
            <div className="flex flex-wrap gap-2">
              {[
                ["json", null, "Valid JSON"],
                ["max_words", "150", "Under 150 words"],
                ["contains", "", "Must mention…"],
                ["not_contains", "As an AI", "No “As an AI”"],
                ["judge", "", "AI judge"],
              ].map(([type, value, label]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => set({ checks: [...draft.checks, { type, value }] })}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-line px-3 text-xs text-muted transition hover:border-accent hover:text-text active:scale-95"
                >
                  <Plus className="size-3" aria-hidden="true" /> {label}
                </button>
              ))}
            </div>
          )}
        </Section>
      </fieldset>

      {!isNew && (
        <Card className="tw-rise gap-4" style={{ animationDelay: "0.2s" }}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-2">
              <span className="text-xs text-muted">Run on</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Models to run on">
                {meta.models.map((m) => {
                  const on = picked.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        const next = on ? picked.filter((x) => x !== m) : [...picked, m];
                        if (next.length) setModels(meta.models.filter((x) => next.includes(x)));
                      }}
                      className={cn(
                        "inline-flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium transition active:scale-95",
                        on ? "border-accent/60 bg-accent/10 text-text" : "border-line text-muted hover:text-text",
                      )}
                    >
                      <span className={cn("flex size-4 items-center justify-center rounded-full border", on ? "border-transparent bg-accent text-accent-ink" : "border-line")}>
                        {on && <Check className="size-3" strokeWidth={3} aria-hidden="true" />}
                      </span>
                      {shortModel(m)} <span className="text-muted">· {modelTier(meta.models, m)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-col items-start gap-1 lg:items-end">
              <Button size="lg" onClick={runNow} disabled={!meta.enabled || !canEdit || running || dirty || left === 0}>
                <Play aria-hidden="true" /> Run {calls} answers
              </Button>
              <span className="text-xs text-muted">
                {!meta.enabled ? "Needs GROQ_API_KEY or GEMINI_API_KEY on the server." : dirty ? "Save your changes first." : `${left} of ${L.runsPerDay} runs left today.`}
              </span>
            </div>
          </div>
        </Card>
      )}

      {running && <Running calls={calls} />}
      {run && !running && saved && <Results run={run} set={saved} />}

      {runs.length > 1 && (
        <Card className="tw-rise gap-3" style={{ animationDelay: "0.25s" }}>
          <CardTitle className="flex items-center gap-2">
            <Clock className="size-5 text-accent" aria-hidden="true" /> Past runs
          </CardTitle>
          <ul className="flex flex-col">
            {runs.map((r) => {
              const w = winner(r.summary);
              return (
                <li key={r.id} className="border-t border-line first:border-t-0">
                  <button
                    type="button"
                    onClick={() => openRun(r.id)}
                    className={cn("flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-2 py-3 text-left text-sm transition hover:bg-card-2/60", run?.id === r.id && "bg-card-2/60")}
                  >
                    <span className="flex-1">{formatTime(r.created_at)}</span>
                    {w && (
                      <span className="flex items-center gap-2 text-xs text-muted">
                        {w.variant} · {shortModel(w.model)} <PassBar passed={w.passed} total={w.total} />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </section>
  );
}

// What the API takes: numbers as numbers, nothing extra.
function toBody(d) {
  return {
    name: d.name.trim(),
    variants: d.variants.map((v) => ({ label: v.label.trim(), template: v.template.trim() })),
    cases: d.cases.map((c) => ({ input: c.input.trim() })),
    checks: d.checks.map((c) =>
      RULES[c.type].needs === "number" ? { type: c.type, value: Number(c.value) } : RULES[c.type].needs === null ? { type: c.type, value: null } : { type: c.type, value: String(c.value).trim() },
    ),
  };
}
const strip = (d) => (d ? toBody(d) : null);
