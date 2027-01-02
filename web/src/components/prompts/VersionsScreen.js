"use client";

// "/<project>/prompts": every feature's prompt versions side by side, from real traces.
// Your app labels calls with span.setPromptVersion("planner v2"); this page compares them.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Crown, FlaskConical, GitCompareArrows } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatDate, formatMs, formatNumber } from "@/lib/utils";
import { per1k, pct, shortModel } from "@/lib/prompts";
import { useProject } from "../ProjectShell";
import { ErrorNote } from "../brand";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardDescription, CardTitle } from "../ui/card";
import { Segmented } from "../ui/controls";
import { Skeleton } from "../ui/skeleton";
import PromptsNav from "./PromptsNav";

const RANGES = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];

// "Best" = fewest errors+fallbacks, then cheapest, then fastest. Needs a few calls to count.
const MIN_CALLS = 5;
function bestOf(rows) {
  const fair = rows.filter((r) => r.version && r.calls >= MIN_CALLS);
  if (fair.length < 2) return null;
  const bad = (r) => r.errorRate + r.fallbackRate;
  return [...fair].sort((a, b) => bad(a) - bad(b) || (a.costPerCall ?? Infinity) - (b.costPerCall ?? Infinity) || a.p95Ms - b.p95Ms)[0];
}

// Newest version compared with the one before it.
function change(now, before, key, lowerIsBetter = true) {
  if (now?.[key] == null || before?.[key] == null || before[key] === 0) return null;
  const diff = (now[key] - before[key]) / before[key];
  if (Math.abs(diff) < 0.02) return null;
  return { diff, good: lowerIsBetter ? diff < 0 : diff > 0 };
}

function Delta({ d, label }) {
  if (!d) return null;
  const Icon = d.diff < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", d.good ? "bg-ok/15 text-ok-text" : "bg-bad/15 text-bad-text")}>
      <Icon className="size-3" aria-hidden="true" />
      {label} {d.diff < 0 ? "−" : "+"}
      {Math.abs(Math.round(d.diff * 100))}%
    </span>
  );
}

function RateBar({ value, tone }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 w-14 overflow-hidden rounded-full bg-card-2">
        <span className={cn("tw-grow-x block h-full origin-left rounded-full", tone)} style={{ width: `${Math.max(value > 0 ? 6 : 0, value * 100)}%` }} />
      </span>
      <span className="font-mono text-xs tabular-nums">{pct(value)}</span>
    </span>
  );
}

function Feature({ name, rows, delay }) {
  const best = bestOf(rows);
  const versioned = rows.filter((r) => r.version);
  const [latest, previous] = [...versioned].sort((a, b) => new Date(b.firstSeen) - new Date(a.firstSeen));
  return (
    <Card className="tw-rise gap-4" style={{ animationDelay: delay }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="font-mono text-base break-all">{name}</CardTitle>
          <CardDescription className="mt-1.5">
            {rows.length} version{rows.length === 1 ? "" : "s"} · {formatNumber(rows.reduce((s, r) => s + r.calls, 0))} calls
          </CardDescription>
        </div>
        {latest && previous && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <span>
              <strong className="font-medium text-text">{latest.version}</strong> vs {previous.version}:
            </span>
            <Delta d={change(latest, previous, "avgTokensIn")} label="tokens in" />
            <Delta d={change(latest, previous, "costPerCall")} label="cost" />
            <Delta d={change(latest, previous, "p95Ms")} label="p95" />
            <Delta d={change(latest, previous, "errorRate")} label="errors" />
          </div>
        )}
      </div>

      {/* Phones: one small card per version. Bigger screens: a table. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((r) => (
          <li key={r.version ?? "none"} className={cn("rounded-2xl border p-3", r === best ? "border-accent/60 bg-accent/5" : "border-line bg-card-2/40")}>
            <div className="flex items-center justify-between gap-2">
              <VersionName r={r} best={r === best} />
              <span className="text-xs text-muted">{formatNumber(r.calls)} calls</span>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <Stat label="Errors"><RateBar value={r.errorRate} tone="bg-bad" /></Stat>
              <Stat label="Fallbacks"><RateBar value={r.fallbackRate} tone="bg-accent" /></Stat>
              <Stat label="p95">{formatMs(r.p95Ms)}</Stat>
              <Stat label="Tokens in / out">{formatNumber(r.avgTokensIn)} / {formatNumber(r.avgTokensOut)}</Stat>
              <Stat label="Per 1,000 calls">{per1k(r.costPerCall)}</Stat>
              <Stat label="Models">{r.models.map((m) => shortModel(m.model)).join(", ") || "-"}</Stat>
            </dl>
          </li>
        ))}
      </ul>
      <div className="-mx-2 hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="px-2 pb-2 font-medium">Version</th>
              <th className="px-2 pb-2 text-right font-medium">Calls</th>
              <th className="px-2 pb-2 font-medium">Errors</th>
              <th className="px-2 pb-2 font-medium">Fallbacks</th>
              <th className="px-2 pb-2 text-right font-medium">p50 / p95</th>
              <th className="px-2 pb-2 text-right font-medium">Tokens in / out</th>
              <th className="px-2 pb-2 text-right font-medium">Per 1,000 calls</th>
              <th className="px-2 pb-2 font-medium">Used</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr
                key={r.version ?? "none"}
                className={cn("tw-rise border-t border-line/70 transition-colors hover:bg-card-2/50", r === best && "bg-accent/5")}
                style={{ animationDelay: `calc(${delay} + ${0.04 * (i + 1)}s)` }}
              >
                <td className="px-2 py-3">
                  <VersionName r={r} best={r === best} />
                  <div className="mt-1 text-xs text-muted">{r.models.map((m) => shortModel(m.model)).join(", ")}</div>
                </td>
                <td className="px-2 py-3 text-right font-mono tabular-nums">{formatNumber(r.calls)}</td>
                <td className="px-2 py-3"><RateBar value={r.errorRate} tone="bg-bad" /></td>
                <td className="px-2 py-3"><RateBar value={r.fallbackRate} tone="bg-accent" /></td>
                <td className="px-2 py-3 text-right font-mono text-xs tabular-nums">
                  {formatMs(r.p50Ms)} <span className="text-muted">/</span> {formatMs(r.p95Ms)}
                </td>
                <td className="px-2 py-3 text-right font-mono text-xs tabular-nums">
                  {formatNumber(r.avgTokensIn)} <span className="text-muted">/</span> {formatNumber(r.avgTokensOut)}
                </td>
                <td className="px-2 py-3 text-right font-mono tabular-nums">{per1k(r.costPerCall)}</td>
                <td className="px-2 py-3 text-xs whitespace-nowrap text-muted">
                  {formatDate(r.firstSeen)} - {formatDate(r.lastSeen)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {best && (
        <p className="text-xs text-muted">
          <Crown className="mr-1 inline size-3.5 text-accent" aria-hidden="true" />
          <strong className="font-medium text-text">{best.version}</strong> has the fewest errors and fallbacks
          {best.costPerCall != null ? " for its cost" : ""}. Versions with under {MIN_CALLS} calls aren&apos;t ranked.
        </p>
      )}
    </Card>
  );
}

function VersionName({ r, best }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={cn("font-mono text-sm", !r.version && "text-muted italic")}>{r.version || "no version"}</span>
      {best && (
        <Badge variant="warning">
          <Crown aria-hidden="true" /> Best
        </Badge>
      )}
    </span>
  );
}

function Stat({ label, children }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted">{label}</dt>
      <dd className="font-mono">{children}</dd>
    </div>
  );
}

function Empty({ base }) {
  return (
    <Card className="tw-rise items-start gap-4" style={{ animationDelay: "0.15s" }}>
      <span className="flex size-12 items-center justify-center rounded-2xl bg-accent/15 text-accent">
        <GitCompareArrows className="size-6" aria-hidden="true" />
      </span>
      <div>
        <CardTitle>No prompt versions yet</CardTitle>
        <CardDescription>
          Label each call with the prompt it used. When you change the prompt, change the label, and this page shows whether the new one is better.
        </CardDescription>
      </div>
      <pre className="w-full rounded-2xl bg-card-2 p-4 font-mono text-[13px] leading-relaxed break-words whitespace-pre-wrap">
        {`await tw.trace("roadmap_draft", async (span) => {\n  span.setPromptVersion("planner v2");\n  // …your model call\n});`}
      </pre>
      <Button asChild variant="outline" size="sm">
        <Link href={`${base}/lab`}>
          <FlaskConical aria-hidden="true" /> Or try a prompt in the Lab
        </Link>
      </Button>
    </Card>
  );
}

export default function VersionsScreen() {
  const { project } = useProject();
  const [range, setRange] = useState("30d");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    api(`/v1/projects/${project.id}/prompt-versions?range=${range}`)
      .then((d) => !cancelled && (setData(d), setError("")))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [project, range]);

  const features = {};
  for (const v of data?.range === range ? data.versions : []) (features[v.name] ||= []).push(v);
  const total = (n) => features[n].reduce((s, r) => s + r.calls, 0);
  // Busiest feature first.
  const names = Object.keys(features)
    .filter((n) => features[n].some((r) => r.version))
    .sort((a, b) => total(b) - total(a));
  const loading = !data || data.range !== range;

  return (
    <section className="flex flex-col gap-5">
      <PromptsNav title="Prompts" subtitle="Changed a prompt? See if the new one is really better: fewer errors, faster, cheaper. These numbers come from your real calls.">
        <Segmented options={RANGES} value={range} onChange={setRange} label="Time range" />
      </PromptsNav>
      <ErrorNote>{error}</ErrorNote>
      {loading && !error ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-56 rounded-3xl" />
          <Skeleton className="h-40 rounded-3xl" />
        </div>
      ) : names.length === 0 ? (
        <Empty base={`/${project.slug}/prompts`} />
      ) : (
        names.map((n, i) => <Feature key={n} name={n} rows={features[n]} delay={`${0.1 + i * 0.06}s`} />)
      )}
    </section>
  );
}
