"use client";

// "/<project>/team": who's in this project, their roles, and invite links.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Crown, Eye, Link2, LoaderCircle, LogOut, ShieldCheck, UserMinus, UserPlus, Users, X } from "lucide-react";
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

export default function TeamScreen() {
  const router = useRouter();
  const { project, user } = useProject();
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
          <h1 className="text-3xl font-semibold tracking-[-0.03em]">Team</h1>
          <p className="mt-1 text-sm text-muted">
            {data.members.length} of {data.limit} people · you are {project.role === "owner" ? "the owner" : `a ${project.role}`}
          </p>
        </div>
      </div>

      <ErrorNote>{error}</ErrorNote>

      {isOwner && (
        <Card className="tw-rise" style={{ animationDelay: "0.14s" }}>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <UserPlus className="size-5 text-accent" aria-hidden="true" /> Invite someone
              </CardTitle>
              <CardDescription>Make a link and send it to them. It works once and expires in 7 days. They sign in with GitHub to join.</CardDescription>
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
                    <span className="text-muted"> · made by {inv.created_by} · expires {formatDate(inv.expires_at)}</span>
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

      <Card className="tw-rise gap-3" style={{ animationDelay: "0.3s" }}>
        <CardTitle>What each role can do</CardTitle>
        <div className="grid gap-3 sm:grid-cols-3">
          {Object.entries(ROLES).map(([key, r]) => (
            <div key={key} className="flex flex-col gap-2 rounded-2xl bg-card-2 p-4">
              <span className="flex items-center gap-2 font-medium">
                <r.Icon className="size-4 text-accent" aria-hidden="true" /> {r.label}
              </span>
              <span className="text-sm text-muted">{r.can}</span>
            </div>
          ))}
        </div>
      </Card>
    </section>
  );
}
