"use client";

// "/<project>/team": who's in this project, their roles, invite links and requests to join.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Crown, Eye, Link2, LoaderCircle, LogOut, Minus, ShieldCheck, UserMinus, UserPlus, UserRoundCheck, Users, X } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatDate } from "@/lib/utils";
import { useProject } from "./ProjectShell";
import ConfirmButton from "./ConfirmButton";
import { ErrorNote } from "./brand";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Skeleton } from "./ui/skeleton";

export const ROLES = {
  owner: { label: "Owner", Icon: Crown, can: "Everything, including members, rename and delete" },
  member: { label: "Member", Icon: ShieldCheck, can: "Everything except managing people and deleting the project" },
  viewer: { label: "Viewer", Icon: Eye, can: "Can look at everything, can't change anything" },
};

export function RoleBadge({ role }) {
  const r = ROLES[role] || ROLES.viewer;
  return (
    <Badge variant={role === "owner" ? "warning" : "outline"}>
      <r.Icon aria-hidden="true" />
      {r.label}
    </Badge>
  );
}

function Avatar({ person, size = 40 }) {
  return person.avatar_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={person.avatar_url} alt="" width={size} height={size} className="rounded-full ring-2 ring-line" style={{ width: size, height: size }} />
  ) : (
    <span className="flex items-center justify-center rounded-full bg-pill text-sm font-semibold text-pill-ink" style={{ width: size, height: size }}>
      {(person.login || "?").slice(0, 2).toUpperCase()}
    </span>
  );
}

function RolePicker({ value, onChange, disabled, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-line bg-card-2 p-1">
      {["member", "viewer"].map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={value === r}
          disabled={disabled}
          onClick={() => onChange(r)}
          className={cn(
            "min-h-8 rounded-full px-3 text-xs font-medium transition disabled:opacity-50",
            value === r ? "bg-pill text-pill-ink" : "text-muted hover:text-text",
          )}
        >
          {ROLES[r].label}
        </button>
      ))}
    </div>
  );
}

// Who can do what. Mirrors the role each API route asks for (myProject(req, need)),
// so if a route's role changes, change its row here too.
const ORDER = ["viewer", "member", "owner"];
const PERMISSIONS = [
  {
    group: "Look around",
    rows: [
      { what: "See overview, traces, users, prompts and activity", from: "viewer" },
      { what: "Filter traces and export them as CSV", from: "viewer" },
    ],
  },
  {
    group: "Work on the project",
    rows: [
      { what: "Create and revoke API keys", from: "member" },
      { what: "Add, edit and pause alert rules", from: "member" },
      { what: "Set the monthly budget", from: "member" },
      { what: "Run the Prompt Lab, build and run evals", from: "member" },
      { what: "Remove old example data", from: "member" },
    ],
  },
  {
    group: "Run the project",
    rows: [
      { what: "Connect the Slack or Discord webhook", from: "owner" },
      { what: "Choose how long traces are kept", from: "owner" },
      { what: "Invite people, approve requests and change roles", from: "owner" },
      { what: "Rename or delete the project", from: "owner" },
    ],
  },
];

function RoleMatrix({ myRole }) {
  const mine = ORDER.indexOf(myRole);
  let row = 0;
  return (
    <Card className="tw-rise gap-4" style={{ animationDelay: "0.3s" }}>
      <div>
        <CardTitle>Who can do what</CardTitle>
        <CardDescription>Each role gets everything the one before it has, plus a bit more. Anyone except the owner can leave.</CardDescription>
      </div>
      <div className="-mx-2 overflow-hidden rounded-2xl border border-line">
        <table className="w-full table-fixed border-collapse text-sm">
          <colgroup>
            <col />
            {ORDER.map((r) => (
              <col key={r} className="w-[3.75rem] sm:w-28" />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="sr-only">Action</th>
              {ORDER.map((r, i) => {
                const R = ROLES[r];
                const me = i === mine;
                return (
                  <th key={r} scope="col" className={cn("relative px-1 pt-4 pb-3 text-center font-medium transition-colors", me ? "bg-accent/10 text-text" : "text-muted")}>
                    {me && <span className="absolute inset-x-0 top-0 h-0.5 bg-accent" aria-hidden="true" />}
                    <span className="flex flex-col items-center gap-1.5">
                      <R.Icon className={cn("size-4", me ? "text-accent" : "")} aria-hidden="true" />
                      <span className="text-xs sm:text-sm">{R.label}</span>
                      {me && <span className="rounded-full bg-accent px-1.5 text-[10px] leading-4 font-semibold text-accent-ink">You</span>}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          {PERMISSIONS.map((g) => (
            <tbody key={g.group}>
              <tr>
                <th colSpan={4} scope="colgroup" className="border-t border-line bg-card-2/60 px-4 py-2 text-left font-mono text-[11px] font-medium tracking-wider text-muted uppercase">
                  {g.group}
                </th>
              </tr>
              {g.rows.map((p) => {
                const need = ORDER.indexOf(p.from);
                const delay = 0.35 + row++ * 0.04;
                return (
                  <tr key={p.what} className="group border-t border-line/60">
                    <th scope="row" className="px-4 py-3 text-left font-normal text-text/90 transition-colors group-hover:text-text">
                      {p.what}
                    </th>
                    {ORDER.map((r, i) => {
                      const yes = i >= need;
                      return (
                        <td key={r} className={cn("px-1 py-3 text-center align-middle transition-colors", i === mine && "bg-accent/10")}>
                          {yes ? (
                            <span
                              className={cn("tw-tick mx-auto flex size-6 items-center justify-center rounded-full", i === need ? "bg-accent text-accent-ink" : "bg-accent/15 text-accent")}
                              style={{ animationDelay: `${delay + i * 0.05}s` }}
                            >
                              <Check className="size-3.5" strokeWidth={3} aria-label="Yes" />
                            </span>
                          ) : (
                            <Minus className="mx-auto size-4 text-muted/40" aria-label="No" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      <p className="flex items-center gap-2 text-xs text-muted">
        <span className="inline-flex size-4 items-center justify-center rounded-full bg-accent text-accent-ink"><Check className="size-2.5" strokeWidth={3} aria-hidden="true" /></span>
        marks the first role that gets it.
      </p>
    </Card>
  );
}

export default function TeamScreen() {
  const router = useRouter();
  const { project, user, reload } = useProject();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [inviteRole, setInviteRole] = useState("member");
  const [link, setLink] = useState(null); // shown once
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const isOwner = project?.role === "owner";

  const load = useCallback(() => api(`/v1/projects/${project.id}/members`).then(setData), [project]);

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    api(`/v1/projects/${project.id}/members`)
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [project]);

  async function run(fn) {
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    }
  }

  const createInvite = () =>
    run(async () => {
      setBusy(true);
      try {
        const res = await api(`/v1/projects/${project.id}/invites`, { method: "POST", body: { role: inviteRole } });
        setLink(res.link);
        setCopied(false);
        await load();
      } finally {
        setBusy(false);
      }
    });

  const changeRole = (userId, role) =>
    run(async () => {
      await api(`/v1/projects/${project.id}/members/${userId}`, { method: "PATCH", body: { role } });
      await load();
    });

  const removeMember = (userId) =>
    run(async () => {
      await api(`/v1/projects/${project.id}/members/${userId}`, { method: "DELETE" });
      if (String(userId) === String(user.id)) router.replace("/app");
      else await load();
    });

  const cancelInvite = (id) =>
    run(async () => {
      await api(`/v1/projects/${project.id}/invites/${id}`, { method: "DELETE" });
      await load();
    });

  const answer = (id, word) =>
    run(async () => {
      try {
        await api(`/v1/projects/${project.id}/requests/${id}/${word}`, { method: "POST" });
      } finally {
        await Promise.all([load(), reload()]); // reload: the dot on the Team tab
      }
    });

  async function copy() {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  }

  if (!project || !data) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-5">
      <div className="tw-rise flex flex-wrap items-end justify-between gap-3" style={{ animationDelay: "0.1s" }}>
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.024em]">Team</h1>
          <p className="mt-1 text-sm text-muted">
            {data.members.length} of {data.limit} people · you are {project.role === "owner" ? "the owner" : `a ${project.role}`}
          </p>
        </div>
      </div>

      <ErrorNote>{error}</ErrorNote>

      {data.requests.length > 0 && (
        <Card className="tw-rise gap-2 border-accent" style={{ animationDelay: "0.12s" }}>
          <CardTitle className="flex items-center gap-2">
            <UserRoundCheck className="size-5 text-accent" aria-hidden="true" /> Waiting for your approval
          </CardTitle>
          <CardDescription className="mb-2">They opened your invite link and can&apos;t see anything yet. Approve only people you know.</CardDescription>
          <ul className="flex flex-col">
            {data.requests.map((q) => (
              <li key={q.id} className="flex flex-wrap items-center gap-4 border-t border-line py-3.5">
                <Avatar person={q} />
                <div className="flex min-w-0 flex-1 basis-52 flex-col">
                  <span className="font-medium">{q.name || q.login}</span>
                  <span className="font-mono text-xs break-all text-muted">
                    {q.email || `@${q.login}`} · wants to be a {q.role}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => answer(q.id, "approve")}>
                    <Check aria-hidden="true" /> Approve
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => answer(q.id, "decline")}>
                    <X aria-hidden="true" /> Decline
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {isOwner && (
        <Card className="tw-rise" style={{ animationDelay: "0.14s" }}>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <UserPlus className="size-5 text-accent" aria-hidden="true" /> Invite someone
              </CardTitle>
              <CardDescription>Make a link and send it to them. Whoever opens it can only ask to join: nobody sees this project until you approve them. The link has no expiry date: it works until you cancel it.</CardDescription>
            </div>
          </CardHeader>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-muted">Join as</span>
            <RolePicker value={inviteRole} onChange={setInviteRole} label="Role for the invite" />
            <span className="text-xs text-muted">{ROLES[inviteRole].can}</span>
            <div className="flex-1" />
            <Button onClick={createInvite} disabled={busy || data.members.length >= data.limit}>
              {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Link2 aria-hidden="true" />} Create invite link
            </Button>
          </div>
          {link && (
            <div className="tw-fade-in flex flex-wrap items-center gap-4 rounded-2xl border border-accent bg-accent/10 p-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-sm font-medium">Copy this link now. It won&apos;t be shown again.</span>
                <code className="font-mono text-sm break-all text-accent">{link}</code>
              </div>
              <Button onClick={copy}>
                {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          )}
          {data.invites.length > 0 && (
            <ul className="flex flex-col">
              {data.invites.map((inv) => (
                <li key={inv.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3 text-sm">
                  <Link2 className="size-4 text-muted" aria-hidden="true" />
                  <span className="flex-1">
                    Open link for a <strong className="font-medium">{ROLES[inv.role].label.toLowerCase()}</strong>
                    <span className="text-muted"> · made by {inv.created_by} on {formatDate(inv.created_at)} · works until you cancel it</span>
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => cancelInvite(inv.id)}>
                    <X aria-hidden="true" /> Cancel
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card className="tw-rise gap-2" style={{ animationDelay: "0.2s" }}>
        <CardTitle className="mb-2 flex items-center gap-2">
          <Users className="size-5 text-accent" aria-hidden="true" /> People
        </CardTitle>
        <ul className="flex flex-col">
          {data.members.map((m, i) => {
            const isMe = String(m.user_id) === String(user?.id);
            return (
              <li
                key={m.user_id}
                className="tw-rise flex flex-wrap items-center gap-4 border-t border-line py-3.5"
                style={{ animationDelay: `${0.25 + i * 0.05}s` }}
              >
                <Avatar person={m} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">
                    {m.name || m.login} {isMe && <span className="text-sm font-normal text-muted">(you)</span>}
                  </span>
                  <span className="font-mono text-xs text-muted">
                    @{m.login} · joined {formatDate(m.created_at)}
                  </span>
                </div>
                {isOwner && m.role !== "owner" ? (
                  <RolePicker value={m.role} onChange={(r) => r !== m.role && changeRole(m.user_id, r)} label={`Role for ${m.login}`} />
                ) : (
                  <RoleBadge role={m.role} />
                )}
                {m.role !== "owner" && (isOwner || isMe) && (
                  <ConfirmButton
                    title={isMe ? `Leave ${project.name}?` : `Remove @${m.login}?`}
                    description={isMe ? "You'll lose access until someone invites you again." : "They lose access straight away. You can invite them again later."}
                    confirmLabel={isMe ? "Leave project" : "Remove"}
                    onConfirm={() => removeMember(m.user_id)}
                  >
                    <Button variant="ghost" size="sm">
                      {isMe ? <LogOut aria-hidden="true" /> : <UserMinus aria-hidden="true" />} {isMe ? "Leave" : "Remove"}
                    </Button>
                  </ConfirmButton>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <RoleMatrix myRole={project.role} />
    </section>
  );
}
