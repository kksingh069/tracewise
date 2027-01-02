"use client";

// "/<project>/users": the people using YOUR app — who calls the AI most, who hits errors, who costs most.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, CircleUserRound, Code, Coins, Search, TriangleAlert, UserX } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatMs, formatNumber } from "@/lib/utils";
import { useProject } from "./ProjectShell";
import { ErrorNote } from "./brand";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Skeleton } from "./ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import Blob from "@/components/Blob";

export const RANGES = [
  { id: "24h", label: "24h" },
  { id: "7d", label: "7d" },
  { id: "30d", label: "30d" },
  { id: "90d", label: "90d" },
];

export const usd = (n) => (n == null ? "no price" : n > 0 && n < 0.01 ? "< $0.01" : `$${n.toFixed(2)}`);
export const pct = (v) => `${Math.round(v * 1000) / 10}%`;
export function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}

export function RangeSwitch({ value, onChange }) {
  return (
    <div role="group" aria-label="Time range" className="tw-edge flex rounded-full border border-line bg-card p-1">
      {RANGES.map((r) => (
        <button
          key={r.id}
          type="button"
          onClick={() => onChange(r.id)}
          aria-pressed={value === r.id}
          className={cn("min-h-9 rounded-full px-4 text-[13px] font-medium transition", value === r.id ? "bg-pill text-pill-ink" : "text-muted hover:text-text")}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

// Initials-style round badge from a user id, coloured the same way every time.
export function UserBadge({ userRef, size = 36 }) {
  const colours = ["var(--accent)", "var(--yellow)", "var(--pill)", "var(--ok)"];
  const sum = [...userRef].reduce((s, c) => s + c.charCodeAt(0), 0);
  const ink = sum % 4 === 2 ? "var(--pill-ink)" : "#170800";
  return (
    <span
      className="flex flex-none items-center justify-center rounded-full font-mono text-xs font-semibold uppercase"
      style={{ width: size, height: size, background: colours[sum % 4], color: ink }}
    >
      {userRef.replace(/^(usr|user|u)[_-]?/i, "").slice(0, 2) || userRef.slice(0, 2)}
    </span>
  );
}

function Tile({ Icon, label, children, sub, delay }) {
  return (
    <Card className="tw-rise gap-3 p-5" style={{ animationDelay: delay }}>
      <span className="flex items-center gap-2 text-[13px] text-muted">
        <Icon className="size-4" aria-hidden="true" /> {label}
      </span>
      <span className="truncate font-mono text-2xl font-medium">{children}</span>
      {sub && <span className="truncate text-xs text-muted">{sub}</span>}
    </Card>
  );
}

export default function UsersScreen() {
  const router = useRouter();
  const { project } = useProject();
  const [range, setRange] = useState("30d");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const typing = useRef(null);

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    const qs = new URLSearchParams({ range });
    if (search) qs.set("q", search);
    api(`/v1/projects/${project.id}/users?${qs}`)
      .then((d) => !cancelled && (setData(d), setError("")))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [project, range, search]);

  const users = data?.range === range ? data.users : null;
  const topCost = users?.filter((u) => u.costUsd != null).sort((a, b) => b.costUsd - a.costUsd)[0];
  const mostErrors = users?.filter((u) => u.errors > 0).sort((a, b) => b.errors - a.errors)[0];

  return (
    <section className="flex flex-col gap-5">
      <div className="tw-rise flex flex-wrap items-end justify-between gap-3" style={{ animationDelay: "0.1s" }}>
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.024em]">Users</h1>
          <p className="mt-1 text-sm text-muted">The people using your app. You only see the id your app sends, not their names.</p>
        </div>
        <RangeSwitch value={range} onChange={setRange} />
      </div>

      <ErrorNote>{error}</ErrorNote>

      {!users ? (
        <div className="grid gap-5 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-3xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <Tile Icon={CircleUserRound} label="Users" delay="0.14s" sub={`who made ${formatNumber(data.totals.calls - data.totals.anonymous_calls)} calls`}>
              {formatNumber(data.totals.users)}
            </Tile>
            <Tile Icon={UserX} label="Calls without a user" delay="0.18s" sub="add span.setUser() in your app to see who">
              {formatNumber(data.totals.anonymous_calls)}
            </Tile>
            <Tile Icon={Coins} label="Costs the most" delay="0.22s" sub={topCost ? usd(topCost.costUsd) : "no priced calls"}>
              {topCost?.userRef || "—"}
            </Tile>
            <Tile Icon={TriangleAlert} label="Most errors" delay="0.26s" sub={mostErrors ? `${mostErrors.errors} errors · ${pct(mostErrors.errorRate)}` : "no errors"}>
              {mostErrors?.userRef || "—"}
            </Tile>
          </div>

          <label className="tw-rise relative max-w-md" style={{ animationDelay: "0.3s" }}>
            <span className="sr-only">Search users</span>
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input
              value={query}
              placeholder="Search user id"
              className="pl-11"
              onChange={(e) => {
                setQuery(e.target.value);
                clearTimeout(typing.current);
                typing.current = setTimeout(() => setSearch(e.target.value.trim()), 300);
              }}
            />
          </label>

          {users.length === 0 && !search ? (
            <Card className="tw-rise items-start gap-3 py-10" style={{ animationDelay: "0.32s" }}>
              <Blob who="claude" wave delay={0.5} />
              <h2 className="text-xl font-semibold">No users yet</h2>
              <p className="max-w-lg text-sm text-muted">
                Your app hasn&apos;t sent a user id with its calls in this period. In the SDK, add <code className="font-mono text-text">span.setUser(user.id)</code> inside{" "}
                <code className="font-mono text-text">tw.trace()</code>. Use an id, not an email: Tracewise doesn&apos;t need personal details.
              </p>
              <Link href={`/${project.slug}/settings`} className="inline-flex items-center gap-1.5 text-sm text-accent">
                <Code className="size-4" aria-hidden="true" /> See the code
              </Link>
            </Card>
          ) : (
            <div className="tw-rise" style={{ animationDelay: "0.32s" }}>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>User</TableHead>
                    <TableHead className="text-right">Calls</TableHead>
                    <TableHead>Errors</TableHead>
                    <TableHead className="text-right">Fallbacks</TableHead>
                    <TableHead className="text-right">Slow (p95)</TableHead>
                    <TableHead className="text-right">Tokens</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                    <TableHead>Last seen</TableHead>
                    <TableHead><span className="sr-only">Open</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className="py-10 text-center text-muted">No user matches that search.</TableCell>
                    </TableRow>
                  )}
                  {users.map((u) => {
                    const href = `/${project.slug}/users/${encodeURIComponent(u.userRef)}`;
                    return (
                      <TableRow key={u.userRef} className="group cursor-pointer" onClick={() => router.push(href)}>
                        <TableCell>
                          <Link href={href} className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                            <UserBadge userRef={u.userRef} />
                            <span className="font-mono font-medium group-hover:text-accent">{u.userRef}</span>
                          </Link>
                        </TableCell>
                        <TableCell className="text-right font-mono">{formatNumber(u.calls)}</TableCell>
                        <TableCell>
                          {u.errors ? (
                            <span className="inline-flex items-center gap-2 font-mono text-xs">
                              <span className="h-1.5 w-12 overflow-hidden rounded-full bg-card-2">
                                <span className="block h-full rounded-full bg-bad" style={{ width: `${Math.min(u.errorRate * 100, 100)}%` }} />
                              </span>
                              {u.errors} · {pct(u.errorRate)}
                            </span>
                          ) : (
                            <span className="font-mono text-xs text-muted">0</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono text-muted">{u.fallbacks}</TableCell>
                        <TableCell className="text-right font-mono">{formatMs(u.p95Ms)}</TableCell>
                        <TableCell className="text-right font-mono text-muted">{formatNumber(u.tokensIn + u.tokensOut)}</TableCell>
                        <TableCell className="text-right font-mono">{usd(u.costUsd)}</TableCell>
                        <TableCell className="text-xs text-muted">{ago(u.lastSeen)}</TableCell>
                        <TableCell className="w-8 pr-4 text-right">
                          <ChevronRight className="inline size-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-text" aria-hidden="true" />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {users.length === 100 && <p className="mt-3 text-xs text-muted">Showing the 100 busiest users. Search to find others.</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
