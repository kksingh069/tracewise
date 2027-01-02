"use client";

// "/<project>/investigator": past reports, "investigate now", and whether fixes may use AI.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Search, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatTime } from "@/lib/utils";
import { can, useProject } from "../ProjectShell";
import SelectField from "../SelectField";
import { ErrorNote } from "../brand";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardDescription, CardTitle } from "../ui/card";
import { Segmented, Toggle } from "../ui/controls";
import { Label } from "../ui/input";
import { Skeleton } from "../ui/skeleton";
import { FIX_RESULTS, METRICS, metricNoun, PERIODS, SIDES } from "./labels";
import Blob from "@/components/Blob";

function StartForm({ project, onError }) {
  const router = useRouter();
  const [metric, setMetric] = useState("error_rate");
  const [windowMinutes, setWindow] = useState(1440);

  async function start() {
    onError("");
    try {
      const { id } = await api(`/v1/projects/${project.id}/investigations`, { method: "POST", body: { metric, windowMinutes } });
      router.push(`/${project.slug}/investigator/${id}`);
    } catch (e) {
      onError(e.message);
    }
  }

  return (
    <Card className="tw-rise" style={{ animationDelay: "0.1s" }}>
      <div>
        <CardTitle>Investigate now</CardTitle>
        <CardDescription>Compares the period you pick with the 7 days before it. When an alert goes off, this runs by itself.</CardDescription>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-2">
          <Label htmlFor="inv-metric">What went wrong</Label>
          <SelectField id="inv-metric" value={metric} onChange={setMetric} options={METRICS} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">In the last</span>
          <Segmented label="Period" value={windowMinutes} onChange={setWindow} options={PERIODS} />
        </div>
        <Button onClick={start}>
          <Search aria-hidden="true" /> Investigate
        </Button>
      </div>
    </Card>
  );
}

function FixSetting({ project, fixes, isOwner, onChange, onError }) {
  async function toggle(enabled) {
    onError("");
    try {
      await api(`/v1/projects/${project.id}/ai-fixes`, { method: "PUT", body: { enabled } });
      onChange(enabled);
    } catch (e) {
      onError(e.message);
    }
  }
  return (
    <Card className="tw-rise gap-4" style={{ animationDelay: "0.14s" }}>
      <div className="flex items-start justify-between gap-4">
        <CardTitle className="flex items-center gap-2 leading-snug">
          <ShieldCheck className="size-5 flex-none text-accent" aria-hidden="true" /> Allow AI to suggest fixes
        </CardTitle>
        <Toggle checked={fixes.allowed} onChange={toggle} disabled={!isOwner} label="Allow AI to suggest fixes" />
      </div>
      <p className="text-sm text-muted">
        Reports never use AI, and nothing leaves Tracewise. A suggested fix does: when a member presses the button, up to 4 saved calls with their prompts are sent to Groq or Google. Don&apos;t allow it if your prompts hold private data.
      </p>
      <p className="text-xs text-muted">
        {isOwner ? "" : "Only the project owner can change this. "}
        {fixes.usedToday} of {fixes.limitPerDay} fixes used today.
      </p>
    </Card>
  );
}

function ReportRow({ report, slug }) {
  const side = SIDES[report.verdict.side] ?? SIDES.unclear;
  const fix = report.approved_at ? { label: "Fix approved", variant: "success" } : FIX_RESULTS[report.fix_result];
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={`/${slug}/investigator/${report.id}`} className="group flex items-center gap-4 rounded-2xl px-2 py-4 transition hover:bg-card-2/60">
        <span className={cn("flex size-10 flex-none items-center justify-center rounded-full", side.cls)}>
          <side.Icon className="size-[18px]" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-medium">{report.verdict.title}</span>
          <span className="text-sm text-muted">
            {report.bad} of {report.calls} calls, looking at {metricNoun(report.metric)}. {formatTime(report.created_at)}, {report.from_alert ? "from an alert" : `by @${report.created_by ?? "a former member"}`}
          </span>
        </span>
        {fix && (
          <Badge variant={fix.variant} className="hidden sm:inline-flex">
            {fix.label}
          </Badge>
        )}
        <ArrowRight className="size-4 flex-none text-muted transition group-hover:translate-x-0.5 group-hover:text-text" aria-hidden="true" />
      </Link>
    </li>
  );
}

export default function InvestigatorScreen() {
  const { project } = useProject();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    api(`/v1/projects/${project.id}/investigations`)
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [project]);

  return (
    <section className="flex flex-col gap-5">
      <div className="tw-rise" style={{ animationDelay: "0.05s" }}>
        <h1 className="text-3xl font-semibold tracking-[-0.024em]">Investigator</h1>
        <p className="mt-1 text-sm text-muted">Something broke? This tells you what, since when, and who needs to fix it. If it&apos;s your prompt, it can test a better one.</p>
      </div>
      <ErrorNote>{error}</ErrorNote>
      {!data ? (
        !error && <Skeleton className="h-64 rounded-3xl" />
      ) : (
        <>
          <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
            {can(project, "member") && <StartForm project={project} onError={setError} />}
            <FixSetting project={project} fixes={data.fixes} isOwner={can(project, "owner")} onError={setError} onChange={(allowed) => setData((d) => ({ ...d, fixes: { ...d.fixes, allowed } }))} />
          </div>
          <Card className="tw-rise gap-2" style={{ animationDelay: "0.18s" }}>
            <CardTitle className="mb-2">Reports</CardTitle>
            {data.investigations.length === 0 ? (
              <div className="flex items-center gap-4">
                <Blob who="groq" size="5.5rem" wave delay={0.5} />
                <p className="text-sm text-muted">No reports yet. The first one appears when an alert goes off, or when you investigate a period yourself.</p>
              </div>
            ) : (
              <ul className="-mx-2 flex flex-col">
                {data.investigations.map((r) => (
                  <ReportRow key={r.id} report={r} slug={project.slug} />
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </section>
  );
}
