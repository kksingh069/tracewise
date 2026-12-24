"use client";

// "/app/admin": who signs up for Tracewise and who comes back. Only for admins
// (ADMIN_USER_IDS on the API). Shows accounts and counts, never anyone's traces.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Activity, ArrowLeft, FolderKanban, Search, ShieldCheck, UserPlus, Users } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatDate, formatNumber } from "@/lib/utils";
import { useSession } from "./useSession";
import AppHeader from "./AppHeader";
import { ErrorNote, GitHubIcon } from "./brand";
import { GoogleIcon } from "./SignInButton";
import { ago } from "./UsersScreen";
import { Card } from "./ui/card";
import { Segmented } from "./ui/controls";
import { Input } from "./ui/input";
import { Skeleton } from "./ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

const DAYS = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

function Tile({ Icon, label, value, sub, delay }) {
  return (
    <Card className="tw-rise gap-3 p-5" style={{ animationDelay: delay }}>
      <span className="flex items-center gap-2 text-[13px] text-muted">
        <Icon className="size-4" aria-hidden="true" /> {label}
      </span>
      <span className="font-mono text-3xl font-medium">{formatNumber(value)}</span>
      {sub && <span className="text-xs text-muted">{sub}</span>}
    </Card>
  );
}

// One bar per day. Hover (or tap) a bar to see the day and the number.
function SignupsChart({ signups }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...signups.map((d) => d.count));
  const total = signups.reduce((s, d) => s + d.count, 0);
  const shown = hover ?? signups.length - 1;
  const day = signups[shown];
  const label = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

  return (
    <Card className="tw-rise gap-5 p-6" style={{ animationDelay: "0.3s" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium">Sign-ups</h2>
          <p className="text-sm text-muted">
            {formatNumber(total)} in the last {signups.length} days
          </p>
        </div>
        <p className="font-mono text-sm" aria-live="polite">
          <span className="text-muted">{label(day.day)} · </span>
          {day.count} {day.count === 1 ? "person" : "people"}
        </p>
      </div>
      <div className="flex h-40 items-end gap-[3px]" onMouseLeave={() => setHover(null)}>
        {signups.map((d, i) => (
          <button
            key={d.day}
            type="button"
            aria-label={`${label(d.day)}: ${d.count}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onClick={() => setHover(i)}
            className="group flex h-full flex-1 items-end"
          >
            <span
              className={cn(
                "tw-grow-y block w-full rounded-t-[4px] transition-colors",
                d.count ? (i === shown ? "bg-accent" : "bg-accent/45 group-hover:bg-accent/80") : "bg-card-2",
              )}
              style={{ height: d.count ? `${Math.max(6, (d.count / max) * 100)}%` : "3px", animationDelay: `${0.3 + i * (0.4 / signups.length)}s` }}
            />
          </button>
        ))}
      </div>
      <div className="flex justify-between font-mono text-[11px] text-muted">
        <span>{label(signups[0].day)}</span>
        <span>Today</span>
      </div>
    </Card>
  );
}

// GitHub vs Google, as one split bar.
function MethodsCard({ totals }) {
  const rows = [
    { label: "GitHub", value: totals.github_only, colour: "var(--pill)", Icon: GitHubIcon },
    { label: "Google", value: totals.google_only, colour: "var(--accent)", Icon: GoogleIcon },
    { label: "Both", value: totals.both, colour: "var(--yellow)", Icon: ShieldCheck },
  ];
  const all = Math.max(1, totals.users);
  return (
    <Card className="tw-rise gap-5 p-6" style={{ animationDelay: "0.34s" }}>
      <div>
        <h2 className="text-lg font-medium">How people sign in</h2>
        <p className="text-sm text-muted">Accounts that linked both count once, under &ldquo;Both&rdquo;.</p>
      </div>
      <div className="flex h-3 overflow-hidden rounded-full bg-card-2">
        {rows.map((r) =>
          r.value ? <span key={r.label} className="tw-grow-x h-full" style={{ width: `${(r.value / all) * 100}%`, background: r.colour }} /> : null,
        )}
      </div>
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2.5">
              <span className="size-2.5 rounded-full" style={{ background: r.colour }} />
              <r.Icon className="size-4" aria-hidden="true" />
              {r.label}
            </span>
            <span className="font-mono">
              {r.value} <span className="text-muted">· {Math.round((r.value / all) * 100)}%</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-auto grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
        <span>
          <span className="block font-mono text-xl">{totals.with_project}</span>
          <span className="text-xs text-muted">made a project</span>
        </span>
        <span>
          <span className="block font-mono text-xl">{totals.sending_traces}</span>
          <span className="text-xs text-muted">sending traces (30 days)</span>
        </span>
      </div>
    </Card>
  );
}

function Avatar({ u }) {
  if (u.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={u.avatar_url} alt="" width="32" height="32" className="size-8 flex-none rounded-full ring-1 ring-line" />;
  }
  return (
    <span className="flex size-8 flex-none items-center justify-center rounded-full bg-pill font-mono text-[11px] font-semibold text-pill-ink uppercase">
      {u.login.slice(0, 2)}
    </span>
  );
}

function status(u) {
  const seen = u.last_seen_at ? Date.now() - new Date(u.last_seen_at) : Infinity;
  if (seen < 86_400_000) return { label: "Today", cls: "bg-ok/15 text-ok" };
  if (seen < 7 * 86_400_000) return { label: "This week", cls: "bg-accent/15 text-accent" };
  if (seen < 30 * 86_400_000) return { label: "This month", cls: "bg-card-2 text-text" };
  return { label: "Away", cls: "bg-card-2 text-muted" };
}

function PeopleTable({ users, me }) {
  const [query, setQuery] = useState("");
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => [u.login, u.name, u.email].some((v) => v && v.toLowerCase().includes(q)));
  }, [users, query]);

  return (
    <section className="tw-rise flex flex-col gap-4" style={{ animationDelay: "0.38s" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium">Everyone</h2>
          <p className="text-sm text-muted">Newest first. Projects and traces count only what they own.</p>
        </div>
        <label className="relative w-full max-w-xs">
          <span className="sr-only">Search people</span>
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, username or email" className="pl-11" />
        </label>
      </div>

      {/* Phones: one card per person */}
      <ul className="flex flex-col gap-3 md:hidden">
        {list.map((u) => {
          const s = status(u);
          return (
            <li key={u.id}>
              <Card className="gap-3 p-4">
                <span className="flex items-center gap-3">
                  <Avatar u={u} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {u.name || u.login} {String(u.id) === String(me) && <span className="text-xs text-accent">(you)</span>}
                    </span>
                    <span className="block truncate text-xs text-muted">{u.email || `@${u.login}`}</span>
                  </span>
                  <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", s.cls)}>{s.label}</span>
                </span>
                <span className="grid grid-cols-3 gap-2 font-mono text-xs">
                  <span><span className="block text-muted">Joined</span>{formatDate(u.created_at)}</span>
                  <span><span className="block text-muted">Projects</span>{u.projects_owned}{u.projects_joined ? ` +${u.projects_joined}` : ""}</span>
                  <span><span className="block text-muted">Traces 30d</span>{formatNumber(u.traces_30d)}</span>
                </span>
              </Card>
            </li>
          );
        })}
      </ul>

      {/* Bigger screens: a table */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Person</TableHead>
              <TableHead>Signs in with</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Last seen</TableHead>
              <TableHead className="text-right">Projects</TableHead>
              <TableHead className="text-right">Traces (30d)</TableHead>
              <TableHead>Last trace</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((u) => {
              const s = status(u);
              return (
                <TableRow key={u.id}>
                  <TableCell>
                    <span className="flex items-center gap-3">
                      <Avatar u={u} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {u.name || u.login} {String(u.id) === String(me) && <span className="text-xs text-accent">(you)</span>}
                        </span>
                        <span className="block truncate text-xs text-muted">{u.email || `@${u.login}`}</span>
                      </span>
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2 text-muted">
                      {u.github && <GitHubIcon className="size-4" />}
                      {u.google && <GoogleIcon className="size-4" />}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{formatDate(u.created_at)}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", s.cls)}>{s.label}</span>
                      <span className="text-xs text-muted">{u.last_seen_at ? ago(u.last_seen_at) : "—"}</span>
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {u.projects_owned}
                    {u.projects_joined > 0 && <span className="text-muted"> +{u.projects_joined} joined</span>}
                  </TableCell>
                  <TableCell className="text-right font-mono">{formatNumber(u.traces_30d)}</TableCell>
                  <TableCell className="text-xs text-muted">{u.last_trace_at ? ago(u.last_trace_at) : "never"}</TableCell>
                </TableRow>
              );
            })}
            {list.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted">Nobody matches that search.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {list.length === 0 && <p className="text-center text-sm text-muted md:hidden">Nobody matches that search.</p>}
    </section>
  );
}

export default function AdminScreen() {
  const { user, signOut } = useSession();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    api(`/v1/admin/overview?days=${days}`)
      .then((b) => !cancelled && (setData(b), setError("")))
      .catch((e) => !cancelled && (e.status === 404 ? setDenied(true) : setError(e.message)));
    return () => {
      cancelled = true;
    };
  }, [user, days]);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10">
      <AppHeader user={user} onSignOut={signOut} />

      <section className="tw-rise flex flex-wrap items-end justify-between gap-4" style={{ animationDelay: "0.05s" }}>
        <div className="flex flex-col gap-2">
          <Link href="/app" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
            <ArrowLeft className="size-4" aria-hidden="true" /> Projects
          </Link>
          <h1 className="text-4xl font-semibold tracking-[-0.024em]">Admin</h1>
          <p className="text-muted">Who uses Tracewise. Accounts and counts only; nobody&apos;s prompts or answers.</p>
        </div>
        {data && <Segmented label="Chart period" options={DAYS} value={days} onChange={setDays} />}
      </section>

      {error && <ErrorNote>{error}</ErrorNote>}

      {denied ? (
        <Card className="tw-rise items-start gap-3 py-10">
          <ShieldCheck className="size-8 text-accent" aria-hidden="true" />
          <h2 className="text-xl font-semibold">Only for admins</h2>
          <p className="max-w-lg text-sm text-muted">
            This page is for whoever runs this Tracewise server. If that&apos;s you, add your user id{" "}
            <code className="font-mono text-text">{user?.id}</code> to <code className="font-mono text-text">ADMIN_USER_IDS</code> in the API&apos;s settings.
          </p>
        </Card>
      ) : !data ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-32 rounded-3xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <Tile Icon={Users} label="People signed up" value={data.totals.users} sub={`${data.totals.new_30d} in the last 30 days`} delay="0.1s" />
            <Tile Icon={UserPlus} label="New this week" value={data.totals.new_7d} sub="joined in the last 7 days" delay="0.14s" />
            <Tile
              Icon={Activity}
              label="Active this week"
              value={data.totals.active_7d}
              sub={`${data.totals.active_1d} today · ${data.totals.active_30d} this month`}
              delay="0.18s"
            />
            <Tile
              Icon={FolderKanban}
              label="Projects"
              value={data.projects}
              sub={`${formatNumber(data.traces_30d)} traces in 30 days`}
              delay="0.22s"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <SignupsChart signups={data.signups} />
            <MethodsCard totals={data.totals} />
          </div>

          <PeopleTable users={data.users} me={user?.id} />
        </>
      )}
    </main>
  );
}
