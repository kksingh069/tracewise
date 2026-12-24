"use client";

// "/<project>/prompts/evals": saved tests for prompts. Each one runs a few test
// inputs through one or two prompt versions and checks every answer.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ListChecks, Plus, Sparkles, Trophy } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatTime } from "@/lib/utils";
import { shortModel } from "@/lib/prompts";
import { can, useProject } from "../ProjectShell";
import { ErrorNote } from "../brand";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardDescription, CardTitle } from "../ui/card";
import { Skeleton } from "../ui/skeleton";
import PromptsNav from "./PromptsNav";

// The row that did best in a run: most passes, then cheapest.
export function winner(summary) {
  if (!summary?.length) return null;
  return [...summary].sort((a, b) => b.passed / b.total - a.passed / a.total || (a.costUsd ?? 0) - (b.costUsd ?? 0))[0];
}

export function PassBar({ passed, total, className }) {
  const rate = total ? passed / total : 0;
  const tone = rate >= 0.8 ? "bg-ok" : rate >= 0.5 ? "bg-accent" : "bg-bad";
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <span className="h-2 w-24 overflow-hidden rounded-full bg-card-2">
        <span className={cn("tw-grow-x block h-full rounded-full", tone)} style={{ width: `${Math.max(rate > 0 ? 6 : 0, rate * 100)}%` }} />
      </span>
      <span className="font-mono text-xs font-semibold tabular-nums">
        {passed}/{total}
      </span>
    </span>
  );
}

export default function EvalsScreen() {
  const router = useRouter();
  const { project } = useProject();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!project) return;
    api(`/v1/projects/${project.id}/evals`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [project]);

  const base = project ? `/${project.slug}/prompts/evals` : "";
  const canEdit = can(project, "member");
  const full = data && data.sets.length >= data.limits.sets;

  return (
    <section className="flex flex-col gap-5">
      <PromptsNav title="Evals" subtitle="Saved tests for your prompts. Run a few inputs through each version on each model, and see which answers pass your rules.">
        {canEdit && (
          <Button onClick={() => router.push(`${base}/new`)} disabled={!data || full}>
            <Plus aria-hidden="true" /> New eval
          </Button>
        )}
      </PromptsNav>
      <ErrorNote>{error}</ErrorNote>

      {!data ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 rounded-3xl" />
          <Skeleton className="h-44 rounded-3xl" />
        </div>
      ) : data.sets.length === 0 ? (
        <Card className="tw-rise gap-5" style={{ animationDelay: "0.1s" }}>
          <div className="flex items-start gap-4">
            <span className="flex size-12 flex-none items-center justify-center rounded-2xl bg-accent/15 text-accent">
              <ListChecks className="size-6" aria-hidden="true" />
            </span>
            <div>
              <CardTitle>Catch a worse prompt before your users do</CardTitle>
              <CardDescription>
                An eval is a small, saved test: your prompt with <code className="font-mono">{"{{input}}"}</code> in it, a few test inputs, and rules every answer must
                pass. Change the prompt, press Run, and you know straight away if it got better or worse.
              </CardDescription>
            </div>
          </div>
          <ol className="grid gap-3 sm:grid-cols-3">
            {[
              ["Write the prompt", "Plan 4 weeks to learn {{input}}. Reply in JSON."],
              ["Add test inputs", "SQL · React · Docker"],
              ["Set the rules", "Valid JSON · under 200 words · judge: “steps are practical”"],
            ].map(([t, ex], i) => (
              <li key={t} className="tw-rise rounded-2xl border border-line bg-card-2/50 p-4" style={{ animationDelay: `${0.15 + i * 0.06}s` }}>
                <span className="font-mono text-xs text-accent">0{i + 1}</span>
                <p className="mt-1 text-sm font-medium">{t}</p>
                <p className="mt-1 font-mono text-xs text-muted">{ex}</p>
              </li>
            ))}
          </ol>
          {canEdit && (
            <Button className="self-start" onClick={() => router.push(`${base}/new?example=1`)}>
              <Sparkles aria-hidden="true" /> Start from this example
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.sets.map((s, i) => {
            const best = winner(s.last_summary);
            return (
              <Link
                key={s.id}
                href={`${base}/${s.id}`}
                className="group tw-rise tw-card tw-edge flex flex-col gap-4 rounded-3xl border border-line bg-card p-6 transition hover:border-muted/60 active:scale-[0.99]"
                style={{ animationDelay: `${0.1 + i * 0.05}s` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-medium">{s.name}</h2>
                    <p className="mt-1.5 text-xs text-muted">
                      {s.variants.map((v) => v.label).join(" vs ")} · {s.case_count} input{s.case_count === 1 ? "" : "s"} · {s.check_count} rule
                      {s.check_count === 1 ? "" : "s"}
                    </p>
                  </div>
                  <ArrowRight className="size-5 flex-none text-muted transition group-hover:translate-x-1 group-hover:text-accent" aria-hidden="true" />
                </div>
                {best ? (
                  <div className="flex flex-col gap-2 rounded-2xl bg-card-2/60 p-3">
                    <span className="flex items-center gap-1.5 text-xs text-muted">
                      <Trophy className="size-3.5 text-accent" aria-hidden="true" /> Last run winner · {formatTime(s.last_run_at)}
                    </span>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm">
                        <strong className="font-medium">{best.variant}</strong> on {shortModel(best.model)}
                      </span>
                      <PassBar passed={best.passed} total={best.total} />
                    </div>
                  </div>
                ) : (
                  <Badge variant="outline">Not run yet</Badge>
                )}
              </Link>
            );
          })}
        </div>
      )}
      {full && <p className="text-xs text-muted">A project can have {data.limits.sets} evals. Delete one to add another.</p>}
    </section>
  );
}
