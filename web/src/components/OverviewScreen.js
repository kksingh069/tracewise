"use client";

// "/<project>" (e.g. /career-os): the Overview dashboard.
// One request (GET /v1/projects/:id/overview) brings every number on this page.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChevronRight, Code, Coins, LoaderCircle, RefreshCw, Sparkles, Timer, Zap } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatMs, formatNumber } from "@/lib/utils";
import { can, useProject } from "./ProjectShell";
import { StatusBadge } from "./traceStatus";
import { ErrorNote } from "./brand";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Skeleton } from "./ui/skeleton";
import { CallsChart, ErrorDonut, ModelBars, SERIES, bucketLabel } from "./overview/charts";

const RANGES = [
  { id: "24h", label: "24h", name: "last 24 hours" },
  { id: "7d", label: "7d", name: "last 7 days" },
  { id: "30d", label: "30d", name: "last 30 days" },
];

const REASONS = {
  rate_limit: "Rate limit (429)",
  timeout: "Timeout",
  server_error: "Server error (5xx)",
  auth_error: "Bad API key",
  bad_request: "Bad request",
  error: "Other",
};

const pct = (v, digits = 1) => `${(v * 100).toFixed(digits).replace(/\.0$/, "")}%`;
const compact = (n) => Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);
const usd = (n) => (n < 0.01 && n > 0 ? "< $0.01" : `$${n.toFixed(2)}`);
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
};

// "↗ 12%" chip. `good` says whether going up is good news (calls) or bad news (latency).
function Change({ value, good = "up", onAccent = false, points = false }) {
  if (value == null) return <span className={cn("rounded-full px-2 py-0.5 text-xs", onAccent ? "bg-accent-ink/15" : "bg-card-2 text-muted")}>new</span>;
  const up = value >= 0;
  const isGood = (up && good === "up") || (!up && good === "down");
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  const text = points ? `${(Math.abs(value) * 100).toFixed(1)} pts` : pct(Math.abs(value));
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        onAccent ? "bg-accent-ink text-accent" : isGood ? "bg-ok/15 text-ok-text" : "bg-bad/15 text-bad-text",
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {text}
    </span>
  );
}

// Plain-English sentences worked out from the numbers.
function insights(o) {
  const out = [];
  const s = o.summary;
  const worst = o.failures[0];
  if (worst) {
    out.push(
      <>
        <span className="font-mono text-text">{worst.model}</span> failed {worst.failures}× with {(REASONS[worst.errorCode] || worst.errorCode).toLowerCase()}, costing{" "}
        {formatMs(worst.wastedMs)} of waiting before a fallback.
      </>,
    );
  }
  if (s.fallbacks) out.push(<>{pct(s.fallbackRate)} of calls needed a second model. Without fallbacks, those would have been errors.</>);
  if (s.change.p95Ms != null && Math.abs(s.change.p95Ms) >= 0.1) {
    out.push(<>The slowest 5% of calls got {s.change.p95Ms > 0 ? "slower" : "faster"} by {pct(Math.abs(s.change.p95Ms), 0)} compared with the period before.</>);
  }
  if (!out.length) out.push(<>No failures in this period. Every call was answered by the first model it tried.</>);
  return out.slice(0, 2);
}

function Empty({ project, onSeed, seeding }) {
  return (
    <Card className="tw-rise items-start gap-4 py-10">
      <span className="flex size-12 items-center justify-center rounded-full bg-accent/15 text-accent">
        <Sparkles className="size-6" aria-hidden="true" />
      </span>
      <div>
        <h2 className="text-xl font-semibold">Nothing to show yet</h2>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">The dashboard fills in as your app sends traces. Add demo traces to see it working now.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onSeed} disabled={seeding || !can(project, "member")}>
          {seeding ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />} Add demo traces
        </Button>
        <Button variant="outline" asChild>
          <Link href={`/${project.slug}/settings`}>
            <Code aria-hidden="true" /> Connect your app
          </Link>
        </Button>
      </div>
    </Card>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-5 lg:grid-cols-[4fr_8fr]">
        <Skeleton className="h-[360px] rounded-3xl" />
        <Skeleton className="h-[360px] rounded-3xl" />
      </div>
      <Skeleton className="h-20 rounded-3xl" />
      <div className="grid gap-5 lg:grid-cols-3">
        <Skeleton className="h-64 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    </div>
  );
}

export default function OverviewScreen() {
  const { project, reload } = useProject();
  const [range, setRange] = useState("7d");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [seeding, setSeeding] = useState(false);
  const [tick, setTick] = useState(0); // bump to refetch

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    // Send the viewer's time zone, so "Monday" on the chart is their Monday.
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    api(`/v1/projects/${project.id}/overview?range=${range}&tz=${encodeURIComponent(tz)}`)
      .then((o) => !cancelled && (setData(o), setError("")))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [project, range, tick]);

  async function seed() {
    setSeeding(true);
    try {
      await api(`/v1/projects/${project.id}/demo-traces`, { method: "POST" });
      await reload();
      setTick((t) => t + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setSeeding(false);
    }
  }

  const rangeName = RANGES.find((r) => r.id === range).name;
  const o = data?.range === range ? data : null; // ignore numbers from the previous range while loading
  const s = o?.summary;
  const base = project ? `/${project.slug}` : "";

  return (
    <section className="flex flex-col gap-5">
      <div className="tw-rise flex flex-wrap items-center gap-3" style={{ animationDelay: "0.1s" }}>
        <h1 className="text-3xl font-semibold tracking-[-0.03em]">Overview</h1>
        <div className="flex-1" />
        <Button variant="outline" size="icon" aria-label="Refresh" onClick={() => setTick((t) => t + 1)}>
          <RefreshCw aria-hidden="true" />
        </Button>
        <div role="group" aria-label="Time range" className="tw-edge flex rounded-full border border-line bg-card p-1">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              aria-pressed={range === r.id}
              className={cn("min-h-9 rounded-full px-4 text-[13px] font-medium transition", range === r.id ? "bg-pill text-pill-ink" : "text-muted hover:text-text")}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <ErrorNote>{error}</ErrorNote>

      {!project || !o ? (
        <Loading />
      ) : project.trace_count === 0 ? (
        <Empty project={project} onSeed={seed} seeding={seeding} />
      ) : (
        <>
          {/* Row 1: reliability + calls over time */}
          <div className="grid gap-5 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
            <Card className="tw-rise gap-5" style={{ animationDelay: "0.14s" }}>
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">Reliability</span>
                <span className="tw-edge flex items-center gap-2.5 rounded-full border border-line bg-card-2 px-3 py-1.5" title="One mark per hour/day: yellow = fine, red = had errors">
                  <span aria-hidden="true" className="flex items-center gap-0.5">
                    {o.timeline.slice(-24).map((t, i) => (
                      <span
                        key={t.at}
                        className="tw-fade-in h-3.5 w-0.5 rounded-sm"
                        style={{ background: !t.calls ? "var(--muted)" : t.errors ? "var(--bad)" : "var(--yellow)", animationDelay: `${0.4 + i * 0.03}s` }}
                      />
                    ))}
                  </span>
                  <span className="font-mono text-[13px] font-medium">{s.calls ? Math.round((1 - s.errorRate) * 100) : "—"}</span>
                  <span className="text-xs text-muted">Health</span>
                </span>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-[13px] text-muted">AI calls · {rangeName}</span>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-[44px] leading-none font-medium tracking-[-0.03em]">{formatNumber(s.calls)}</span>
                  <Change value={s.change.calls} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  ["Success", s.calls ? pct(s.successes / s.calls) : "—", "var(--ok)"],
                  ["p95 latency", formatMs(s.p95Ms), "var(--yellow)"],
                  ["Tokens", compact(s.tokensIn + s.tokensOut), "var(--accent)"],
                  ["Fallbacks", formatNumber(s.fallbacks), "var(--muted)"],
                ].map(([label, value, mark]) => (
                  <div key={label} className="tw-edge flex flex-col gap-2.5 rounded-2xl border border-line bg-card-2 px-4 py-3.5">
                    <span className="flex items-center gap-2 text-[13px] text-muted">
                      <span className="h-3.5 w-[3px] rounded-sm" style={{ background: mark }} />
                      {label}
                    </span>
                    <span className="font-mono text-[22px] font-medium">{value}</span>
                  </div>
                ))}
              </div>
            </Card>

            <div className="tw-rise tw-edge tw-on-accent flex flex-col gap-3.5 overflow-hidden rounded-3xl bg-accent p-6 text-accent-ink" style={{ animationDelay: "0.2s" }}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium opacity-80">Calls over time</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[40px] leading-none font-medium tracking-[-0.03em]">{formatNumber(s.calls)}</span>
                    <Change value={s.change.calls} onAccent />
                  </div>
                </div>
                <span className="text-[13px] font-medium opacity-80">Move over the chart to inspect</span>
              </div>
              <CallsChart timeline={o.timeline} step={o.step} />
            </div>
          </div>

          {/* Row 2: endpoints */}
          {o.endpoints.length > 0 && (
            <Card className="tw-rise flex-col items-stretch gap-3 py-4 sm:flex-row sm:items-center sm:gap-5 sm:py-3.5 sm:pr-4 sm:pl-6" style={{ animationDelay: "0.26s" }}>
              <span className="flex-none text-sm text-muted sm:w-20">Endpoints</span>
              <div className="grid flex-1 grid-cols-1 gap-1 min-[480px]:grid-cols-2 md:grid-cols-4 md:gap-0">
                {o.endpoints.slice(0, 4).map((e, i) => {
                  const c = SERIES[i % SERIES.length];
                  return (
                    <Link
                      key={e.name}
                      href={`${base}/traces?q=${encodeURIComponent(e.name)}`}
                      className="group flex min-h-13 items-center gap-3 rounded-2xl px-2 py-1.5 transition hover:bg-card-2 md:rounded-none md:border-l md:border-line md:px-4 md:py-1 md:hover:bg-transparent"
                    >
                      <span className="flex size-10 flex-none items-center justify-center rounded-full font-mono text-[15px] font-semibold uppercase" style={{ background: c.fill, color: c.ink }}>
                        {e.name[0]}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate font-mono text-[13px] text-muted group-hover:text-text">{e.name}</span>
                        <span className="flex items-baseline gap-2">
                          <span className="font-mono text-[15px] font-medium">{formatNumber(e.calls)}</span>
                          <span className="font-mono text-xs text-muted">p95 {formatMs(e.p95Ms)}</span>
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
              <Button variant="outline" size="icon" asChild className="hidden sm:inline-flex">
                <Link href={`${base}/traces`} aria-label="All traces">
                  <ChevronRight aria-hidden="true" />
                </Link>
              </Button>
            </Card>
          )}

          {/* Row 3: models, cost, insights */}
          <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,3.4fr)_minmax(0,3.6fr)]">
            <Card className="tw-rise gap-4" style={{ animationDelay: "0.32s" }}>
              <div className="flex items-center justify-between">
                <span className="font-medium">Share of calls by model</span>
                <span className="text-[13px] text-muted">{rangeName}</span>
              </div>
              {o.models.length ? <ModelBars models={o.models} /> : <p className="text-sm text-muted">No answered calls in this period.</p>}
            </Card>

            <Card className="tw-rise gap-4" style={{ animationDelay: "0.38s" }}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-medium">
                  <Coins className="size-4 text-accent" aria-hidden="true" /> Cost estimate
                </span>
                <span className="text-[13px] text-muted">{rangeName}</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-4xl font-medium">{usd(s.costUsd)}</span>
                <span className="text-sm text-muted">at paid rates</span>
              </div>
              <ul className="flex flex-col gap-2 text-[13px]">
                {o.models.slice(0, 4).map((m, i) => (
                  <li key={m.model} className="flex items-center gap-2.5">
                    <span className="size-2.5 flex-none rounded-[3px]" style={{ background: SERIES[i % SERIES.length].fill }} />
                    <span className="min-w-0 flex-1 truncate font-mono">{m.model}</span>
                    <span className="font-mono text-muted">{m.costUsd == null ? "no price" : usd(m.costUsd)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-auto text-xs leading-relaxed text-muted">
                {compact(s.tokensIn)} tokens in · {compact(s.tokensOut)} out. What these calls would cost on a paid plan, using example rates.
              </p>
            </Card>

            <Card className="tw-rise gap-3.5" style={{ animationDelay: "0.44s" }}>
              <span className="flex items-center gap-2.5 font-medium">
                <Sparkles className="size-5 text-accent" aria-hidden="true" /> Insights
              </span>
              <ul className="flex flex-col gap-2.5 text-sm leading-relaxed text-muted">
                {insights(o).map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
              <div className="mt-auto grid grid-cols-2 gap-2.5">
                <div className="tw-edge flex flex-col gap-1.5 rounded-2xl border border-line bg-card-2 px-3.5 py-3">
                  <span className="flex items-center gap-1.5 text-xs text-muted">
                    <Timer className="size-3.5" aria-hidden="true" /> Slowest endpoint
                  </span>
                  <span className="truncate font-mono text-sm">{[...o.endpoints].sort((a, b) => b.p95Ms - a.p95Ms)[0]?.name || "—"}</span>
                </div>
                <div className="tw-edge flex flex-col gap-1.5 rounded-2xl border border-line bg-card-2 px-3.5 py-3">
                  <span className="flex items-center gap-1.5 text-xs text-muted">
                    <Zap className="size-3.5" aria-hidden="true" /> Error rate
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="font-mono text-sm">{pct(s.errorRate)}</span>
                    {s.change.errorRate != null && <Change value={s.change.errorRate} good="down" points />}
                  </span>
                </div>
              </div>
            </Card>
          </div>

          {/* Row 4: failures + recent */}
          <div className="grid gap-5 lg:grid-cols-[minmax(0,4.4fr)_minmax(0,7.6fr)]">
            <Card className="tw-rise gap-4" style={{ animationDelay: "0.5s" }}>
              <div>
                <span className="font-medium">Why models failed</span>
                <p className="mt-1 text-[13px] text-muted">Every failed attempt, including ones a fallback rescued.</p>
              </div>
              {o.failures.length ? (
                <ErrorDonut
                  total={o.failures.reduce((n, f) => n + f.failures, 0)}
                  slices={Object.values(
                    o.failures.reduce((acc, f) => {
                      const label = REASONS[f.errorCode] || f.errorCode;
                      acc[label] = { label, value: (acc[label]?.value || 0) + f.failures };
                      return acc;
                    }, {}),
                  )}
                />
              ) : (
                <p className="text-sm text-muted">No failed attempts in this period.</p>
              )}
            </Card>

            <Card className="tw-rise gap-2.5" style={{ animationDelay: "0.56s" }}>
              <div className="flex items-center justify-between">
                <span className="font-medium">Recent traces</span>
                <Link href={`${base}/traces`} className="group inline-flex min-h-8 items-center gap-1.5 text-[13px] hover:text-accent">
                  View all <ArrowUpRight className="size-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                </Link>
              </div>
              <div className="flex flex-col">
                {o.recent.map((r, i) => (
                  <Link
                    key={r.id}
                    href={`${base}/traces/${r.id}`}
                    className="tw-rise grid grid-cols-[84px_minmax(0,1.4fr)_auto] items-center gap-3.5 border-t border-line py-3 text-[13px] transition hover:bg-card-2/60 sm:grid-cols-[96px_minmax(0,1.4fr)_110px_minmax(0,1.2fr)_60px]"
                    style={{ animationDelay: `${0.6 + i * 0.05}s` }}
                  >
                    <span className="flex flex-col gap-0.5">
                      <span className="font-mono">{bucketLabel(r.started_at, "hour")}</span>
                      <span className="text-xs text-muted">{ago(r.started_at)}</span>
                    </span>
                    <span className="truncate font-mono font-medium">{r.name}</span>
                    <StatusBadge status={r.status} />
                    <span className="hidden truncate font-mono text-muted sm:block">{r.final_model || "—"}</span>
                    <span className="hidden text-right font-mono sm:block">{formatMs(r.latency_ms)}</span>
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </section>
  );
}
