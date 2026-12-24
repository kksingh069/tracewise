"use client";

// "/<project>/users/<userRef>": one user of your app — totals, their sessions, their latest calls.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Clock, Coins, Hash, ListFilter, Rows3, TriangleAlert } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatMs, formatNumber, formatTime } from "@/lib/utils";
import { useProject } from "./ProjectShell";
import { StatusBadge } from "./traceStatus";
import { ErrorNote } from "./brand";
import { Button } from "./ui/button";
import { Card, CardDescription, CardTitle } from "./ui/card";
import { Skeleton } from "./ui/skeleton";
import { RangeSwitch, UserBadge, ago, pct, usd } from "./UsersScreen";

function duration(startIso, endIso) {
  const ms = new Date(endIso) - new Date(startIso);
  if (ms < 60_000) return `${Math.max(1, Math.round(ms / 1000))}s`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} min`;
  return `${(ms / 3_600_000).toFixed(1)} h`;
}

function Stat({ Icon, label, children }) {
  return (
    <div className="tw-edge flex flex-col gap-2 rounded-2xl border border-line bg-card-2 p-4">
      <span className="flex items-center gap-2 text-xs text-muted">
        <Icon className="size-3.5" aria-hidden="true" /> {label}
      </span>
      <span className="font-mono text-[17px]">{children}</span>
    </div>
  );
}

export default function UserDetailScreen() {
  const { userRef: raw } = useParams();
  const userRef = decodeURIComponent(raw);
  const { project } = useProject();
  const [range, setRange] = useState("30d");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    api(`/v1/projects/${project.id}/users/${encodeURIComponent(userRef)}?range=${range}`)
      .then((d) => !cancelled && (setData(d), setError("")))
      .catch((e) => !cancelled && (setData(null), setError(e.message)));
    return () => {
      cancelled = true;
    };
  }, [project, userRef, range]);

  const base = project ? `/${project.slug}` : "";
  const d = data?.range === range ? data : null;
  const busiest = d ? Math.max(...d.sessions.map((s) => s.calls), 1) : 1;

  return (
    <section className="flex flex-col gap-5">
      <Link href={`${base}/users`} className="tw-rise inline-flex w-fit items-center gap-2 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden="true" /> All users
      </Link>

      <div className="tw-rise flex flex-wrap items-center gap-4" style={{ animationDelay: "0.05s" }}>
        <UserBadge userRef={userRef} size={52} />
        <div className="flex flex-col gap-1">
          <h1 className="font-mono text-3xl font-semibold tracking-[-0.02em]">{userRef}</h1>
          {d && (
            <span className="text-sm text-muted">
              First seen {ago(d.user.firstSeen)} · last seen {ago(d.user.lastSeen)}
            </span>
          )}
        </div>
        <div className="flex-1" />
        <RangeSwitch value={range} onChange={setRange} />
      </div>

      <ErrorNote>{error}</ErrorNote>

      {!d ? (
        !error && <Skeleton className="h-64 rounded-3xl" />
      ) : (
        <>
          <div className="tw-rise grid grid-cols-2 gap-3 md:grid-cols-5" style={{ animationDelay: "0.1s" }}>
            <Stat Icon={Rows3} label="Calls">{formatNumber(d.user.calls)}</Stat>
            <Stat Icon={TriangleAlert} label="Errors">
              {d.user.errors} <span className="text-muted">· {pct(d.user.errorRate)}</span>
            </Stat>
            <Stat Icon={Clock} label="p95 latency">{formatMs(d.user.p95Ms)}</Stat>
            <Stat Icon={Hash} label="Tokens">{formatNumber(d.user.tokensIn + d.user.tokensOut)}</Stat>
            <Stat Icon={Coins} label="Cost estimate">{usd(d.user.costUsd)}</Stat>
          </div>

          <Card className="tw-rise gap-4" style={{ animationDelay: "0.16s" }}>
            <div>
              <CardTitle>Sessions</CardTitle>
              <CardDescription>A session is a burst of use. After 30 minutes without a call, the next call starts a new one.</CardDescription>
            </div>
            <ol className="flex flex-col gap-3">
              {d.sessions.map((s, i) => (
                <li
                  key={s.no}
                  className="tw-rise tw-edge grid items-center gap-4 rounded-2xl border border-line bg-card-2 p-4 md:grid-cols-[150px_minmax(0,1fr)_auto]"
                  style={{ animationDelay: `${0.2 + Math.min(i, 10) * 0.04}s` }}
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-sm">{formatTime(s.startedAt)}</span>
                    <span className="text-xs text-muted">
                      Session {s.no} · {duration(s.startedAt, s.endedAt)}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-col gap-2">
                    {/* One bar per session, as long as its share of the busiest session. */}
                    <div className="h-2 rounded-full bg-card" aria-hidden="true">
                      <div
                        className={cn("tw-grow-x h-full rounded-full", s.errors ? "bg-bad" : s.fallbacks ? "bg-accent" : "bg-ok")}
                        style={{ width: `${Math.max((s.calls / busiest) * 100, 4)}%`, animationDelay: `${0.25 + i * 0.05}s` }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {s.names.map((n) => (
                        <span key={n} className="rounded-md bg-card px-1.5 py-0.5 font-mono text-[11px] text-muted">
                          {n}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs">
                    <span>{s.calls} calls</span>
                    {s.errors > 0 && <span className="text-bad-text">{s.errors} errors</span>}
                    {s.fallbacks > 0 && <span className="text-accent">{s.fallbacks} fallbacks</span>}
                    <Link
                      href={`${base}/traces?user=${encodeURIComponent(userRef)}&from=${s.startedAt.slice(0, 10)}`}
                      className="text-muted underline-offset-4 hover:text-text hover:underline"
                    >
                      calls
                    </Link>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="tw-rise gap-2" style={{ animationDelay: "0.22s" }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Latest calls</CardTitle>
              <Button variant="outline" size="sm" asChild>
                <Link href={`${base}/traces?user=${encodeURIComponent(userRef)}`}>
                  <ListFilter aria-hidden="true" /> All of this user&apos;s traces
                </Link>
              </Button>
            </div>
            <div className="flex flex-col">
              {d.latest.map((t) => (
                <Link
                  key={t.id}
                  href={`${base}/traces/${t.id}`}
                  className="grid grid-cols-[110px_minmax(0,1fr)_auto] items-center gap-3.5 border-t border-line py-3 text-[13px] transition hover:bg-card-2/60 sm:grid-cols-[130px_minmax(0,1fr)_110px_minmax(0,1fr)_64px]"
                >
                  <span className="font-mono text-xs text-muted">{formatTime(t.started_at)}</span>
                  <span className="truncate font-mono font-medium">{t.name}</span>
                  <StatusBadge status={t.status} />
                  <span className="hidden truncate font-mono text-muted sm:block">{t.final_model || "—"}</span>
                  <span className="hidden text-right font-mono sm:block">{formatMs(t.latency_ms)}</span>
                </Link>
              ))}
            </div>
          </Card>
        </>
      )}
    </section>
  );
}
