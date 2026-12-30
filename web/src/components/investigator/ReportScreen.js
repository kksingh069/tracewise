"use client";

// "/<project>/investigator/<id>": one report. The answer first, then the proof, then the fix.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatMs, formatTime } from "@/lib/utils";
import { useProject } from "../ProjectShell";
import { ErrorNote } from "../brand";
import { Card, CardDescription, CardTitle } from "../ui/card";
import { Skeleton } from "../ui/skeleton";
import FixCard from "./FixCard";
import { metricNoun, SIDES } from "./labels";

const CODE_WORDS = { rate_limit: "rate limit", server_error: "server error", timeout: "took too long", auth_error: "key refused", bad_request: "request refused", error: "answer not usable" };
const GROUPS = [
  ["feature", "Feature"],
  ["version", "Prompt version"],
  ["model", "Model that answered"],
  ["user", "User"],
];

function Answer({ inv }) {
  const { verdict } = inv;
  const side = SIDES[verdict.side] ?? SIDES.unclear;
  return (
    <Card className="tw-rise gap-6 p-6 sm:p-8" style={{ animationDelay: "0.08s" }}>
      <div className="flex flex-wrap items-start justify-between gap-5">
        <h1 className="max-w-2xl text-2xl leading-tight font-semibold tracking-[-0.02em] sm:text-3xl">{verdict.title}</h1>
        <div className={cn("flex items-center gap-3 rounded-2xl px-4 py-3", side.cls)}>
          <side.Icon className="size-5 flex-none" aria-hidden="true" />
          <span className="flex flex-col text-sm">
            <span className="font-medium">{side.label}</span>
            <span className="opacity-80">{side.hint}</span>
          </span>
        </div>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="mb-2 text-sm font-medium">Why we think so</h2>
          <ul className="flex flex-col gap-2 text-sm text-muted">
            {verdict.evidence.map((e) => (
              <li key={e} className="border-l-2 border-line pl-3">
                {e}
              </li>
            ))}
          </ul>
        </div>
        {verdict.next.length > 0 && (
          <div>
            <h2 className="mb-2 text-sm font-medium">What to do</h2>
            <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-muted marker:text-accent">
              {verdict.next.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </Card>
  );
}

// When it happened: one bar per slice of the period, with the bad calls in orange-red.
function WhenChart({ inv }) {
  const { timeline, totals } = inv.facts;
  const max = Math.max(1, ...timeline.map((t) => t.calls));
  return (
    <Card className="tw-rise" style={{ animationDelay: "0.12s" }}>
      <div>
        <CardTitle>When it happened</CardTitle>
        <CardDescription>{totals.first_bad ? `First one ${formatTime(totals.first_bad)}, last one ${formatTime(totals.last_bad)}.` : "No problem calls in this period."}</CardDescription>
      </div>
      <div className="flex h-32 items-end gap-1" role="img" aria-label={`${totals.bad} of ${totals.calls} calls were a problem`}>
        {timeline.map((t) => (
          <div key={t.slot} title={`${t.calls} calls, ${t.bad} a problem`} className="flex h-full flex-1 flex-col justify-end overflow-hidden rounded-t">
            <div className="w-full bg-muted/35" style={{ height: `${((t.calls - t.bad) / max) * 100}%` }} />
            <div className="w-full bg-bad" style={{ height: `${(t.bad / max) * 100}%` }} />
            {!t.calls && <div className="h-0.5 w-full bg-line" />}
          </div>
        ))}
      </div>
      <div className="flex justify-between gap-4 text-xs text-muted">
        <span>{formatTime(inv.from_at)}</span>
        <span>{formatTime(inv.to_at)}</span>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-muted">
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm bg-bad" /> {metricNoun(inv.metric)}
        </span>
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm bg-muted/35" /> other calls
        </span>
      </div>
    </Card>
  );
}

function Models({ facts }) {
  return (
    <Card className="tw-rise" style={{ animationDelay: "0.16s" }}>
      <div>
        <CardTitle>The models</CardTitle>
        <CardDescription>How often each one failed, compared with the week before.</CardDescription>
      </div>
      {facts.models.length === 0 ? (
        <p className="text-sm text-muted">These calls didn&apos;t say which models they tried.</p>
      ) : (
        <ul className="flex flex-col gap-4 text-sm">
          {facts.models.map((m) => {
            const now = Math.round((m.failed / m.tried) * 100);
            const reasons = facts.failures.filter((f) => f.model === m.model && f.provider === m.provider);
            return (
              <li key={`${m.provider} ${m.model}`} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-mono text-[13px] break-words">{m.model}</span>
                  <span className="flex-none">
                    <strong className="font-medium">{now}%</strong> <span className="text-muted">was {m.tried_before ? `${Math.round((m.failed_before / m.tried_before) * 100)}%` : "not used"}</span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-card-2" aria-hidden="true">
                  <div className={cn("h-full rounded-full", now ? "bg-bad" : "")} style={{ width: `${now}%` }} />
                </div>
                {reasons.length > 0 && <span className="text-xs text-muted">{reasons.map((r) => `${CODE_WORDS[r.code] ?? r.code}: ${r.calls}`).join(", ")}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Where({ facts }) {
  return (
    <Card className="tw-rise" style={{ animationDelay: "0.2s" }}>
      <div>
        <CardTitle>Where it happened</CardTitle>
        <CardDescription>Problem calls out of all calls, for each part of your app.</CardDescription>
      </div>
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {GROUPS.filter(([k]) => facts.groups[k].some((g) => g.bad)).map(([k, label]) => (
          <div key={k} className="min-w-0">
            <h3 className="mb-2 text-sm font-medium">{label}</h3>
            <ul className="flex flex-col text-sm">
              {facts.groups[k].slice(0, 4).map((g) => (
                <li key={g.value} className="flex items-baseline justify-between gap-3 border-t border-line py-2 first:border-t-0">
                  <span className="min-w-0 truncate font-mono text-[13px]" title={g.value}>
                    {k === "version" ? g.version : g.value}
                  </span>
                  <span className={cn("flex-none", g.bad ? "" : "text-muted")}>
                    {g.bad} of {g.calls}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Examples({ facts, slug }) {
  if (!facts.examples.length) return null;
  return (
    <Card className="tw-rise gap-3" style={{ animationDelay: "0.24s" }}>
      <CardTitle>Examples</CardTitle>
      <ul className="-mx-2 flex flex-col">
        {facts.examples.map((t) => (
          <li key={t.id} className="border-t border-line first:border-t-0">
            <Link href={`/${slug}/traces/${t.id}`} className="group flex items-center gap-4 rounded-xl px-2 py-3 transition hover:bg-card-2/60">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
                <span>
                  {t.name} <span className="text-muted">{t.prompt_version}</span>
                </span>
                <span className="truncate text-muted">{t.error_message || `Answered in ${formatMs(t.latency_ms)}${t.final_model ? ` by ${t.final_model}` : ""}`}</span>
              </span>
              <span className="hidden flex-none text-xs text-muted sm:inline">{formatTime(t.started_at)}</span>
              <ArrowRight className="size-4 flex-none text-muted group-hover:text-text" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function ReportScreen() {
  const { project } = useProject();
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => api(`/v1/projects/${project.id}/investigations/${id}`).then(setData), [project, id]);
  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    api(`/v1/projects/${project.id}/investigations/${id}`)
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [project, id]);

  const inv = data?.investigation;
  return (
    <section className="flex flex-col gap-5">
      <div className="tw-rise flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <Link href={project ? `/${project.slug}/investigator` : "#"} className="inline-flex items-center gap-2 transition hover:text-text">
          <ArrowLeft className="size-4" aria-hidden="true" /> All reports
        </Link>
        {inv && (
          <span>
            {formatTime(inv.created_at)}, {inv.alert_title ? "started by an alert" : `by @${inv.created_by_login ?? "a former member"}`}
          </span>
        )}
      </div>
      <ErrorNote>{error}</ErrorNote>
      {!inv ? (
        !error && <Skeleton className="h-72 rounded-3xl" />
      ) : (
        <>
          <Answer inv={inv} />
          <FixCard project={project} inv={inv} fixes={data.fixes} onChange={load} />
          {inv.facts.totals.calls > 0 && (
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <WhenChart inv={inv} />
              <Models facts={inv.facts} />
            </div>
          )}
          {inv.facts.totals.bad > 0 && <Where facts={inv.facts} />}
          <Examples facts={inv.facts} slug={project.slug} />
        </>
      )}
    </section>
  );
}
