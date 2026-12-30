"use client";

// "/<project>/activity": the audit log — who did what, newest first.
import { useEffect, useState } from "react";
import { Ban, Bell, BellOff, Coins, Download, FolderPlus, History, KeyRound, Link2, LogIn, LogOut, Pencil, ShieldCheck, Sparkles, Trash2, UserMinus, WandSparkles, Webhook, X } from "lucide-react";
import { api } from "@/lib/api";
import { formatTime } from "@/lib/utils";
import { useProject } from "./ProjectShell";
import { ErrorNote } from "./brand";
import { Card } from "./ui/card";
import { Skeleton } from "./ui/skeleton";

const ROLE = { owner: "owner", member: "member", viewer: "viewer" };

// How each kind of event is shown: an icon, a colour and a sentence.
const EVENTS = {
  "project.created": { Icon: FolderPlus, tone: "ok", text: (d) => <>created the project <b>{d.name}</b></> },
  "project.renamed": { Icon: Pencil, tone: "muted", text: (d) => <>renamed the project from <b>{d.from}</b> to <b>{d.to}</b></> },
  "key.created": { Icon: KeyRound, tone: "ok", text: (d) => <>created API key <b>{d.name}</b> <code>••••{d.last4}</code></> },
  "key.revoked": { Icon: Ban, tone: "bad", text: (d) => <>revoked API key <b>{d.name}</b> <code>••••{d.last4}</code></> },
  "invite.created": { Icon: Link2, tone: "accent", text: (d) => <>made an invite link for a <b>{ROLE[d.role]}</b></> },
  "invite.revoked": { Icon: X, tone: "muted", text: (d) => <>cancelled an invite link for a <b>{ROLE[d.role]}</b></> },
  "join.requested": { Icon: LogIn, tone: "accent", text: (d) => <>asked to join as a <b>{ROLE[d.role]}</b></> },
  "join.approved": { Icon: ShieldCheck, tone: "ok", text: (d) => <>let <b>@{d.login}</b> join as a <b>{ROLE[d.role]}</b></> },
  "join.declined": { Icon: X, tone: "muted", text: (d) => <>declined <b>@{d.login}</b></> },
  "member.joined": { Icon: LogIn, tone: "ok", text: (d) => <>joined as a <b>{ROLE[d.role]}</b></> },
  "member.role_changed": { Icon: ShieldCheck, tone: "accent", text: (d, who) => <>changed {who(d.userId)} from <b>{d.from}</b> to <b>{d.to}</b></> },
  "member.removed": { Icon: UserMinus, tone: "bad", text: (d, who) => <>removed {who(d.userId)} from the project</> },
  "member.left": { Icon: LogOut, tone: "muted", text: () => <>left the project</> },
  "alert.created": { Icon: Bell, tone: "accent", text: (d) => <>created the alert rule <b>{d.name}</b></> },
  "alert.enabled": { Icon: Bell, tone: "ok", text: (d) => <>turned on the alert rule <b>{d.name}</b></> },
  "alert.disabled": { Icon: BellOff, tone: "muted", text: (d) => <>turned off the alert rule <b>{d.name}</b></> },
  "alert.deleted": { Icon: Trash2, tone: "bad", text: (d) => <>deleted the alert rule <b>{d.name}</b></> },
  "budget.set": { Icon: Coins, tone: "accent", text: (d) => <>set the monthly budget to <b>${d.usd}</b></> },
  "budget.cleared": { Icon: Coins, tone: "muted", text: () => <>removed the monthly budget</> },
  "webhook.set": { Icon: Webhook, tone: "accent", text: (d) => <>sent alerts to <code>{d.where}</code></> },
  "alert_email.on": { Icon: Bell, tone: "ok", text: () => <>turned on alert emails</> },
  "alert_email.off": { Icon: BellOff, tone: "muted", text: () => <>turned off alert emails</> },
  "ai_fixes.on": { Icon: WandSparkles, tone: "ok", text: () => <>allowed AI to suggest fixes</> },
  "ai_fixes.off": { Icon: WandSparkles, tone: "muted", text: () => <>stopped AI from suggesting fixes</> },
  "fix.approved": { Icon: WandSparkles, tone: "ok", text: (d) => <>approved a new prompt for <b>{d.name}</b>: {d.new} of {d.total} passed, before {d.current}</> },
  "webhook.cleared": { Icon: Webhook, tone: "muted", text: () => <>removed the alert webhook</> },
  "export.csv": { Icon: Download, tone: "muted", text: (d) => <>downloaded <b>{d.rows}</b> traces as a CSV file</> },
  "demo.added": { Icon: Sparkles, tone: "accent", text: (d) => <>added <b>{d.traces}</b> demo traces</> },
};

const TONES = {
  ok: "bg-ok/15 text-ok-text",
  bad: "bg-bad/15 text-bad-text",
  accent: "bg-accent/15 text-accent",
  muted: "bg-card-2 text-muted",
};

export default function ActivityScreen() {
  const { project } = useProject();
  const [items, setItems] = useState(null);
  const [people, setPeople] = useState({});
  const [error, setError] = useState("");

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    Promise.all([api(`/v1/projects/${project.id}/activity`), api(`/v1/projects/${project.id}/members`)])
      .then(([a, m]) => {
        if (cancelled) return;
        setItems(a.activity);
        setPeople(Object.fromEntries(m.members.map((p) => [String(p.user_id), p.login])));
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [project]);

  const who = (id) => <b>@{people[String(id)] || "a former member"}</b>;

  return (
    <section className="flex flex-col gap-5">
      <div className="tw-rise" style={{ animationDelay: "0.1s" }}>
        <h1 className="text-3xl font-semibold tracking-[-0.024em]">Activity</h1>
        <p className="mt-1 text-sm text-muted">Every important change in this project: keys, people and settings. Newest first.</p>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <Card className="tw-rise gap-0" style={{ animationDelay: "0.14s" }}>
        {!items ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="flex items-center gap-2 py-6 text-muted">
            <History className="size-4" aria-hidden="true" /> Nothing has happened yet.
          </p>
        ) : (
          <ol className="relative flex flex-col">
            {items.map((a, i) => {
              const ev = EVENTS[a.action] || { Icon: History, tone: "muted", text: () => a.action };
              return (
                <li key={a.id} className="tw-rise relative flex gap-4 pb-5 last:pb-0" style={{ animationDelay: `${0.18 + Math.min(i, 12) * 0.04}s` }}>
                  {i < items.length - 1 && <span aria-hidden="true" className="absolute top-10 bottom-0 left-[19px] w-px bg-line" />}
                  <span className={`relative flex size-10 flex-none items-center justify-center rounded-full ${TONES[ev.tone]}`}>
                    <ev.Icon className="size-[18px]" aria-hidden="true" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-1 text-sm [&_b]:font-medium [&_b]:text-text [&_code]:font-mono [&_code]:text-xs">
                    <span className="text-muted">
                      <b>{a.name || (a.login ? `@${a.login}` : "Someone")}</b> {ev.text(a.details || {}, who)}
                    </span>
                    <span className="font-mono text-xs text-muted">{formatTime(a.created_at)}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </section>
  );
}
