"use client";

// One trace: what happened, which models were tried (the fallback timeline), prompt and response.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Clock, Copy, Cpu, Hash, Layers, User } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatMs, formatNumber, formatTime } from "@/lib/utils";
import { useProject } from "./ProjectShell";
import { StatusBadge } from "./traceStatus";
import { ErrorNote } from "./brand";
import TraceText, { isEmpty } from "./TraceText";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Skeleton } from "./ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import Blob, { blobFor } from "@/components/Blob";

const pretty = (v) => (typeof v === "string" ? v : JSON.stringify(v, null, 2));

const ERROR_LABELS = {
  rate_limit: "rate limit",
  timeout: "timed out",
  server_error: "server error",
  auth_error: "auth error",
  bad_request: "bad request",
  error: "error",
};

function Stat({ Icon, label, children }) {
  return (
    <div className="tw-edge flex flex-col gap-2 rounded-2xl border border-line bg-card-2 p-4">
      <span className="flex items-center gap-2 text-xs text-muted">
        <Icon className="size-3.5" aria-hidden="true" /> {label}
      </span>
      <span className="font-mono text-[15px]">{children}</span>
    </div>
  );
}

function CopyButton({ text, label = "Copy" }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {done ? "Copied" : label}
    </Button>
  );
}

// Each attempt as a bar placed where it happened in time, so you can see the
// wasted time before the model that finally answered.
function Timeline({ attempts, total }) {
  if (!attempts.length) {
    return <p className="text-sm text-muted">Your app didn&apos;t say which models it tried for this call.</p>;
  }
  const span = Math.max(total, attempts.reduce((s, a) => s + a.latency_ms, 0), 1);
  // Where each bar starts: the total time of the attempts before it.
  const starts = attempts.map((_, i) => attempts.slice(0, i).reduce((s, a) => s + a.latency_ms, 0));
  return (
    <div className="flex flex-col gap-3">
      {attempts.map((a, i) => {
        const left = (starts[i] / span) * 100;
        const width = Math.max((a.latency_ms / span) * 100, 1.5);
        return (
          <div key={a.position} className="grid grid-cols-[44px_minmax(110px,220px)_1fr_56px] items-center gap-3 sm:grid-cols-[56px_minmax(150px,220px)_1fr_64px] sm:gap-4">
            <Blob who={blobFor(a.model, a.provider)} size="100%" className="aspect-square h-auto!" failed={!a.ok} delay={0.3 + i * 0.25} />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="truncate font-mono text-[13px]">{a.model}</span>
              <span className={cn("text-xs", a.ok ? "text-ok-text" : "text-bad-text")}>
                {a.ok ? `${a.http_status || 200} · answered` : `${a.http_status ? `${a.http_status} · ` : ""}${ERROR_LABELS[a.error_code] || a.error_code || "failed"}`}
                <span className="text-muted"> · {a.provider}</span>
              </span>
            </div>
            <div className="relative h-4 rounded-md bg-card-2">
              <div
                className={cn("tw-grow-x absolute top-0 h-full rounded-md", a.ok ? "bg-accent" : "bg-bad")}
                style={{ left: `${left}%`, width: `${width}%`, animationDelay: `${0.15 + i * 0.25}s` }}
              />
            </div>
            <span className="text-right font-mono text-[13px]">{formatMs(a.latency_ms)}</span>
          </div>
        );
      })}
      {attempts.length > 1 && (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
          {attempts.map((a, i) => (
            <span key={a.position} className="flex items-center gap-2">
              {i > 0 && <ArrowRight className="size-3.5" aria-hidden="true" />}
              <Badge variant={a.ok ? "success" : "destructive"}>{a.model}</Badge>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function TraceDetailScreen() {
  const { traceId } = useParams();
  const { project } = useProject();
  const [trace, setTrace] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!project) return;
    api(`/v1/projects/${project.id}/traces/${traceId}`)
      .then((b) => setTrace(b.trace))
      .catch((e) => setError(e.message));
  }, [project, traceId]);

  const back = project ? `/${project.slug}/traces` : "/app";

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!trace) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-24" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  const failed = trace.attempts.filter((a) => !a.ok).length;
  const tags = Object.entries(trace.tags || {});

  return (
    <section className="flex flex-col gap-5">
      <Link href={back} className="tw-rise inline-flex w-fit items-center gap-2 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden="true" /> All traces
      </Link>

      <div className="tw-rise flex flex-wrap items-start justify-between gap-4" style={{ animationDelay: "0.05s" }}>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-3xl font-semibold tracking-[-0.02em]">{trace.name}</h1>
            <StatusBadge status={trace.status} />
            {trace.status === "fallback" && <span className="text-sm text-muted">after {failed} failed attempt{failed === 1 ? "" : "s"}</span>}
          </div>
          <p className="font-mono text-xs text-muted">
            {trace.id} · {formatTime(trace.started_at)}
            {trace.prompt_version && ` · ${trace.prompt_version}`}
          </p>
        </div>
        <CopyButton text={trace.id} label="Copy ID" />
      </div>

      <div className="tw-rise grid grid-cols-2 gap-3 md:grid-cols-5" style={{ animationDelay: "0.1s" }}>
        <Stat Icon={Cpu} label="Model used">{trace.final_model || "none"}</Stat>
        <Stat Icon={Clock} label="Time taken">{formatMs(trace.latency_ms)}</Stat>
        <Stat Icon={Hash} label="Tokens in / out">
          {trace.tokens_in != null ? `${formatNumber(trace.tokens_in)} / ${formatNumber(trace.tokens_out)}` : "—"}
        </Stat>
        <Stat Icon={Layers} label="Models tried">{trace.attempts.length || 1}</Stat>
        <Stat Icon={User} label="User">{trace.user_ref || "—"}</Stat>
      </div>

      {trace.error_message && <ErrorNote>{trace.error_message}</ErrorNote>}

      <Card className="tw-rise" style={{ animationDelay: "0.15s" }}>
        <CardHeader>
          <div>
            <CardTitle>Timeline</CardTitle>
            <CardDescription>Each model it tried, in order. Red is time lost on a model that failed.</CardDescription>
          </div>
        </CardHeader>
        <Timeline attempts={trace.attempts} total={trace.latency_ms} />
      </Card>

      <Card className="tw-rise" style={{ animationDelay: "0.2s" }}>
        <Tabs defaultValue="io">
          <TabsList aria-label="Trace content">
            <TabsTrigger value="io">Input &amp; output</TabsTrigger>
            <TabsTrigger value="meta">Metadata</TabsTrigger>
            <TabsTrigger value="raw">Raw JSON</TabsTrigger>
          </TabsList>
          <TabsContent value="io" className="grid gap-4 lg:grid-cols-2">
            {[
              ["Prompt", trace.input, <>Your app didn&apos;t send this prompt. Send it as <code>input</code> with the next call.</>],
              [
                "Response",
                trace.output,
                trace.status === "error" ? "The call failed, so there is no answer to show." : <>Your app didn&apos;t send this answer. Send it as <code>output</code> with the next call.</>,
              ],
            ].map(([title, value, missing]) => (
              <div key={title} className="flex min-w-0 flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-[0.06em] text-muted uppercase">{title}</span>
                  {!isEmpty(value) && <CopyButton text={pretty(value)} />}
                </div>
                <TraceText value={value} missing={missing} showHelp={title === "Prompt" || trace.status !== "error"} />
              </div>
            ))}
          </TabsContent>
          <TabsContent value="meta">
            <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
              {[
                ["Prompt version", trace.prompt_version],
                ["User", trace.user_ref],
                ["Started", formatTime(trace.started_at)],
                ["Received", formatTime(trace.created_at)],
              ].map(([k, v]) => (
                <div key={k} className="flex flex-col gap-1">
                  <dt className="text-muted">{k}</dt>
                  <dd className="font-mono">{v || "—"}</dd>
                </div>
              ))}
              <div className="flex flex-col gap-2 sm:col-span-2">
                <dt className="text-muted">Tags</dt>
                <dd className="flex flex-wrap gap-2">
                  {tags.length ? tags.map(([k, v]) => <Badge key={k} variant="outline" className="font-mono">{k}={String(v)}</Badge>) : "—"}
                </dd>
              </div>
            </dl>
          </TabsContent>
          <TabsContent value="raw">
            <pre className="max-h-[520px] overflow-auto rounded-2xl bg-card-2 p-4 font-mono text-xs leading-relaxed">{JSON.stringify(trace, null, 2)}</pre>
          </TabsContent>
        </Tabs>
      </Card>
    </section>
  );
}
