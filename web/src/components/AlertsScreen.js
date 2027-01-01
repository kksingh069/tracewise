"use client";

// "/<project>/alerts": alert rules, monthly budget, where notifications go, and history.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BellRing,
  CircleCheck,
  Coins,
  Gauge,
  LoaderCircle,
  Plus,
  RefreshCw,
  Send,
  Siren,
  Trash2,
  Webhook,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatTime } from "@/lib/utils";
import { can, useProject } from "./ProjectShell";
import ConfirmButton from "./ConfirmButton";
import SelectField from "./SelectField";
import { ErrorNote } from "./brand";
import { Button } from "./ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Input, Label } from "./ui/input";
import { Skeleton } from "./ui/skeleton";

// How each metric is typed in and shown. p95 is typed in seconds but stored in ms.
const METRICS = {
  error_rate: { label: "Error rate", unit: "%", step: 0.5, toStore: (v) => v, toShow: (v) => v, fmt: (v) => `${round(v)}%` },
  fallback_rate: { label: "Fallback rate", unit: "%", step: 0.5, toStore: (v) => v, toShow: (v) => v, fmt: (v) => `${round(v)}%` },
  p95_ms: { label: "Slow-call time (p95)", unit: "s", step: 0.1, toStore: (v) => v * 1000, toShow: (v) => v / 1000, fmt: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`) },
  calls: { label: "Number of calls", unit: "calls", step: 1, toStore: (v) => v, toShow: (v) => v, fmt: (v) => `${Math.round(v)}` },
  cost_usd: { label: "Cost", unit: "$", step: 0.1, toStore: (v) => v, toShow: (v) => v, fmt: (v) => `$${Number(v).toFixed(2)}` },
};
const WINDOWS = [
  { minutes: 15, label: "15 min" },
  { minutes: 60, label: "1 hour" },
  { minutes: 1440, label: "24 hours" },
];
const PRESETS = [
  { name: "High error rate", metric: "error_rate", threshold: 5, windowMinutes: 60, minCalls: 10 },
  { name: "Slow responses", metric: "p95_ms", threshold: 5, windowMinutes: 60, minCalls: 10 },
  { name: "Many fallbacks", metric: "fallback_rate", threshold: 20, windowMinutes: 60, minCalls: 10 },
  { name: "Daily cost", metric: "cost_usd", threshold: 1, windowMinutes: 1440, minCalls: 0 },
];

function round(v) {
  return Math.round(v * 10) / 10;
}

function ago(iso) {
  if (!iso) return "not checked yet";
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  return m < 1 ? "checked just now" : m < 60 ? `checked ${m} min ago` : `checked ${Math.round(m / 60)} h ago`;
}

function Toggle({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-7 w-12 flex-none rounded-full border border-line transition disabled:opacity-50",
        checked ? "bg-accent" : "bg-card-2",
      )}
    >
      <span className={cn("absolute top-0.5 size-[22px] rounded-full bg-pill shadow transition-[left]", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

function Segmented({ options, value, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="tw-edge inline-flex rounded-full border border-line bg-card-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("min-h-8 rounded-full px-3 text-xs font-medium transition", value === o.value ? "bg-pill text-pill-ink" : "text-muted hover:text-text")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function RuleCard({ rule, canEdit, onToggle, onDelete, delay }) {
  const m = METRICS[rule.metric];
  const firing = rule.enabled && rule.status === "firing";
  const value = rule.last_value;
  const share = value == null ? 0 : Math.min(value / (rule.threshold || 1), 1.5);
  const windowLabel = WINDOWS.find((w) => w.minutes === rule.window_minutes)?.label;
  return (
    <Card className={cn("tw-rise gap-4", firing && "border-bad/60", !rule.enabled && "opacity-60")} style={{ animationDelay: delay }}>
      <div className="flex items-start gap-3">
        <span className={cn("mt-1.5 size-2.5 flex-none rounded-full", firing ? "tw-live bg-bad" : rule.enabled ? "bg-ok" : "bg-muted")} aria-hidden="true" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-medium">{rule.name}</span>
          <span className="text-sm text-muted">
            {m.label} over {windowLabel} above <span className="font-mono text-text">{m.fmt(rule.threshold)}</span>
          </span>
        </div>
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", firing ? "bg-bad/15 text-bad-text" : rule.enabled ? "bg-ok/15 text-ok-text" : "bg-card-2 text-muted")}>
          {firing ? "Over the limit" : rule.enabled ? "OK" : "Off"}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="font-mono text-2xl font-medium">{value == null ? "—" : m.fmt(value)}</span>
          <span className="text-xs text-muted">{ago(rule.last_checked_at)}</span>
        </div>
        {/* Bar: where the current value is compared with the limit (the white tick). */}
        <div className="relative h-2 rounded-full bg-card-2" aria-hidden="true">
          <div className={cn("tw-grow-x absolute inset-y-0 left-0 rounded-full", firing ? "bg-bad" : "bg-ok")} style={{ width: `${(share / 1.5) * 100}%`, animationDelay: delay }} />
          <span className="absolute -top-1 h-4 w-0.5 rounded bg-pill" style={{ left: `${(1 / 1.5) * 100}%` }} title="Limit" />
        </div>
      </div>

      {canEdit && (
        <div className="flex items-center justify-between border-t border-line pt-3">
          <label className="flex items-center gap-2.5 text-sm text-muted">
            <Toggle checked={rule.enabled} onChange={onToggle} label={`Turn ${rule.name} ${rule.enabled ? "off" : "on"}`} /> {rule.enabled ? "On" : "Off"}
          </label>
          <ConfirmButton title={`Delete "${rule.name}"?`} description="Its history stays, but it won't be checked any more." confirmLabel="Delete rule" onConfirm={onDelete}>
            <Button variant="ghost" size="sm">
              <Trash2 aria-hidden="true" /> Delete
            </Button>
          </ConfirmButton>
        </div>
      )}
    </Card>
  );
}

function NewRuleForm({ onCreate, onCancel }) {
  const [form, setForm] = useState({ name: "", metric: "error_rate", threshold: 5, windowMinutes: 60, minCalls: 10 });
  const [busy, setBusy] = useState(false);
  const m = METRICS[form.metric];
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    await onCreate({ ...form, threshold: m.toStore(Number(form.threshold)), minCalls: Number(form.minCalls) });
    setBusy(false);
  }

  return (
    <Card className="tw-fade-in gap-5">
      <div className="flex items-center justify-between">
        <CardTitle>New alert rule</CardTitle>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onCancel}>
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <span className="self-center text-sm text-muted">Start from:</span>
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => setForm({ ...p, threshold: METRICS[p.metric].toShow(METRICS[p.metric].toStore(p.threshold)) })}
            className="tw-edge rounded-full border border-line bg-card-2 px-3 py-1.5 text-xs transition hover:border-muted"
          >
            {p.name}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="rule-name">Name</Label>
            <Input id="rule-name" required maxLength={60} placeholder="e.g. High error rate" value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="rule-metric">Watch</Label>
            <SelectField id="rule-metric" value={form.metric} onChange={(metric) => set({ metric })} options={Object.entries(METRICS).map(([value, x]) => ({ value, label: x.label }))} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="rule-threshold">Alert when above ({m.unit})</Label>
            <Input id="rule-threshold" type="number" min="0" step={m.step} required value={form.threshold} onChange={(e) => set({ threshold: e.target.value })} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Over the last</span>
            <Segmented label="Time window" value={form.windowMinutes} onChange={(v) => set({ windowMinutes: v })} options={WINDOWS.map((w) => ({ value: w.minutes, label: w.label }))} />
          </div>
          {!["calls", "cost_usd"].includes(form.metric) && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="rule-min">Wait until there are at least</Label>
              <div className="flex items-center gap-2">
                <Input id="rule-min" type="number" min="0" className="w-28" value={form.minCalls} onChange={(e) => set({ minCalls: e.target.value })} />
                <span className="text-sm text-muted">calls (so 1 error in 2 calls doesn&apos;t count as 50%)</span>
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={busy || !form.name.trim()}>
            {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />} Create rule
          </Button>
          <span className="text-xs text-muted">Checked whenever your app sends traces (at most once a minute), and once a day.</span>
        </div>
      </form>
    </Card>
  );
}

function BudgetCard({ budget, canEdit, onSave }) {
  const [value, setValue] = useState(budget.usd ?? "");
  const pct = budget.usd ? (budget.spentUsd / budget.usd) * 100 : 0;
  const monthName = new Date(`${budget.month}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "long", timeZone: "UTC" });
  return (
    <Card className="tw-rise gap-4" style={{ animationDelay: "0.2s" }}>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Coins className="size-5 text-accent" aria-hidden="true" /> Monthly budget
          </CardTitle>
          <CardDescription>A warning at 80% and again at 100%. Uses the same example prices as the Overview&apos;s cost estimate.</CardDescription>
        </div>
      </CardHeader>
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-3xl font-medium">${budget.spentUsd.toFixed(2)}</span>
        <span className="text-sm text-muted">{budget.usd ? `of $${Number(budget.usd).toFixed(2)} in ${monthName}` : `spent in ${monthName}`}</span>
      </div>
      {budget.usd && (
        <div className="relative h-3 rounded-full bg-card-2" aria-label={`${Math.round(pct)}% of budget used`}>
          <div
            className={cn("tw-grow-x absolute inset-y-0 left-0 rounded-full", pct >= 100 ? "bg-bad" : pct >= 80 ? "bg-yellow" : "bg-ok")}
            style={{ width: `${Math.min(pct, 100)}%` }}
          />
          <span className="absolute -top-1 h-5 w-0.5 rounded bg-pill" style={{ left: "80%" }} title="80% warning" />
        </div>
      )}
      {canEdit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave(value === "" ? null : Number(value));
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="budget">Budget per month ($)</Label>
            <Input id="budget" type="number" min="0.01" step="0.01" placeholder="e.g. 5" className="w-40" value={value} onChange={(e) => setValue(e.target.value)} />
          </div>
          <Button type="submit" variant="secondary">
            Save budget
          </Button>
          {budget.usd && (
            <Button type="button" variant="ghost" onClick={() => (setValue(""), onSave(null))}>
              Remove
            </Button>
          )}
        </form>
      )}
    </Card>
  );
}

function WebhookCard({ webhook, email, isOwner, onSave, onTest, onEmail }) {
  const [url, setUrl] = useState("");
  const [testing, setTesting] = useState(false);
  return (
    <Card className="tw-rise gap-4" style={{ animationDelay: "0.24s" }}>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Webhook className="size-5 text-accent" aria-hidden="true" /> Where alerts go
          </CardTitle>
          <CardDescription>
            Alerts always appear on this page. They can also go to the owner&apos;s email, and to Slack or Discord with a webhook address. Slack: Apps → Incoming Webhooks. Discord: channel settings → Integrations → Webhooks.
          </CardDescription>
        </div>
      </CardHeader>
      <div className="flex items-center gap-2 text-sm">
        {webhook.set ? (
          <>
            <CircleCheck className="size-4 text-ok-text" aria-hidden="true" /> Sending to <code className="font-mono text-muted">{webhook.display}</code>
          </>
        ) : (
          <span className="text-muted">No Slack or Discord yet.</span>
        )}
      </div>
      {email.ready && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <span className="min-w-0 break-words">{email.on ? <>Emailing {email.to ? <span className="text-muted">{email.to}</span> : "the owner"}</> : <span className="text-muted">Alert emails are off.</span>}</span>
          {isOwner && (
            <Button type="button" variant="outline" size="sm" onClick={() => onEmail(!email.on)}>
              {email.on ? "Turn off emails" : "Turn on emails"}
            </Button>
          )}
        </div>
      )}
      {isOwner ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onSave(url.trim())) setUrl("");
          }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor="webhook">Webhook address</Label>
            <Input id="webhook" type="url" autoComplete="off" placeholder="https://hooks.slack.com/services/…" value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
          <Button type="submit" variant="secondary" disabled={!url.trim()}>
            Save
          </Button>
          {webhook.set && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={testing}
                onClick={async () => {
                  setTesting(true);
                  await onTest();
                  setTesting(false);
                }}
              >
                {testing ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />} Send test
              </Button>
              <Button type="button" variant="ghost" onClick={() => onSave(null)}>
                Remove
              </Button>
            </>
          )}
        </form>
      ) : (
        <p className="text-xs text-muted">Only the project owner can change this.</p>
      )}
    </Card>
  );
}

const EVENT_LOOK = {
  fired: { Icon: Siren, cls: "bg-bad/15 text-bad-text" },
  resolved: { Icon: CircleCheck, cls: "bg-ok/15 text-ok-text" },
  budget_80: { Icon: Gauge, cls: "bg-yellow/15 text-yellow" },
  budget_100: { Icon: Gauge, cls: "bg-bad/15 text-bad-text" },
  test: { Icon: Send, cls: "bg-card-2 text-muted" },
};

export default function AlertsScreen() {
  const { project, reload } = useProject();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [checking, setChecking] = useState(false);
  const canEdit = can(project, "member");
  const isOwner = can(project, "owner");

  const load = useCallback(() => api(`/v1/projects/${project.id}/alerts`).then(setData), [project]);

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    api(`/v1/projects/${project.id}/alerts`)
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [project]);

  async function run(fn, done) {
    setError("");
    setNotice("");
    try {
      await fn();
      await load();
      await reload(); // updates the red dot in the sidebar
      if (done) setNotice(done);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }

  const base = project ? `/v1/projects/${project.id}` : "";
  const firing = data?.rules.filter((r) => r.enabled && r.status === "firing") || [];

  return (
    <section className="flex flex-col gap-5">
      <div className="tw-rise flex flex-wrap items-end justify-between gap-3" style={{ animationDelay: "0.1s" }}>
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.024em]">Alerts</h1>
          <p className="mt-1 text-sm text-muted">Get told when errors, slow calls or costs go past a limit you choose.</p>
        </div>
        {canEdit && data && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={checking}
              onClick={async () => {
                setChecking(true);
                await run(() => api(`${base}/alerts/check`, { method: "POST" }), "Checked every rule just now.");
                setChecking(false);
              }}
            >
              {checking ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />} Check now
            </Button>
            {!adding && data.rules.length < data.limit && (
              <Button onClick={() => setAdding(true)}>
                <Plus aria-hidden="true" /> New rule
              </Button>
            )}
          </div>
        )}
      </div>

      <ErrorNote>{error}</ErrorNote>
      {notice && <p className="tw-fade-in rounded-2xl bg-ok/15 px-4 py-3 text-sm text-ok-text">{notice}</p>}

      {!data ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Skeleton className="h-48 rounded-3xl" />
          <Skeleton className="h-48 rounded-3xl" />
        </div>
      ) : (
        <>
          {/* Status banner */}
          <div
            className={cn(
              "tw-rise tw-edge flex flex-wrap items-center gap-4 rounded-3xl border p-5",
              firing.length ? "border-bad/60 bg-bad/10" : "border-line bg-card",
            )}
            style={{ animationDelay: "0.12s" }}
          >
            <span className={cn("flex size-12 flex-none items-center justify-center rounded-full", firing.length ? "bg-bad/20 text-bad-text" : "bg-ok/15 text-ok-text")}>
              {firing.length ? <BellRing className="size-6" aria-hidden="true" /> : <CircleCheck className="size-6" aria-hidden="true" />}
            </span>
            <div className="min-w-0 flex-1 basis-52">
              <div className="text-lg font-medium">
                {firing.length ? `${firing.length} thing${firing.length === 1 ? " needs" : "s need"} a look` : data.rules.length ? "All clear" : "No alert rules yet"}
              </div>
              <div className="text-sm text-muted">
                {firing.length
                  ? firing.map((r) => r.name).join(", ")
                  : data.rules.length
                    ? `${data.rules.filter((r) => r.enabled).length} rule${data.rules.length === 1 ? "" : "s"} watching ${project.name}.`
                    : "Start with the four most apps need: errors, slow calls, backup models and daily cost."}
              </div>
            </div>
            {canEdit && data.rules.length === 0 && (
              <Button className="sm:ml-auto" onClick={() => run(() => api(`${base}/alerts/recommended`, { method: "POST" }), "Four rules are watching this project. Change or turn off any of them below.")}>
                <Plus aria-hidden="true" /> Add recommended rules
              </Button>
            )}
          </div>

          {adding && (
            <NewRuleForm
              onCancel={() => setAdding(false)}
              onCreate={async (body) => {
                if (await run(() => api(`${base}/alerts`, { method: "POST", body }), `Created “${body.name}”.`)) setAdding(false);
              }}
            />
          )}

          {data.rules.length > 0 && (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {data.rules.map((rule, i) => (
                <RuleCard
                  key={rule.id}
                  rule={rule}
                  canEdit={canEdit}
                  delay={`${0.16 + i * 0.05}s`}
                  onToggle={(enabled) => run(() => api(`${base}/alerts/${rule.id}`, { method: "PATCH", body: { enabled } }))}
                  onDelete={() => run(() => api(`${base}/alerts/${rule.id}`, { method: "DELETE" }))}
                />
              ))}
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <BudgetCard
              key={data.budget.usd ?? "none"}
              budget={data.budget}
              canEdit={canEdit}
              onSave={(budgetUsd) => run(() => api(`${base}/budget`, { method: "PUT", body: { budgetUsd } }), budgetUsd ? "Budget saved." : "Budget removed.")}
            />
            <WebhookCard
              webhook={data.webhook}
              email={data.email}
              onEmail={(enabled) => run(() => api(`${base}/alert-email`, { method: "PUT", body: { enabled } }), enabled ? "Alert emails are on." : "Alert emails are off.")}
              isOwner={isOwner}
              onSave={(url) => run(() => api(`${base}/webhook`, { method: "PUT", body: { url } }), url ? "Webhook saved. Send a test to check it." : "Webhook removed.")}
              onTest={() => run(() => api(`${base}/webhook/test`, { method: "POST" }), "Test message sent. Check your Slack or Discord.")}
            />
          </div>

          <Card className="tw-rise gap-0" style={{ animationDelay: "0.28s" }}>
            <CardTitle className="mb-4">History</CardTitle>
            {data.events.length === 0 ? (
              <p className="text-sm text-muted">Nothing yet. When something goes over its limit, or is fine again, you&apos;ll see it here.</p>
            ) : (
              <ol className="flex flex-col">
                {data.events.map((e) => {
                  const look = EVENT_LOOK[e.kind];
                  return (
                    <li key={e.id} className="flex items-start gap-3.5 border-t border-line py-3.5 first:border-t-0">
                      <span className={cn("flex size-9 flex-none items-center justify-center rounded-full", look.cls)}>
                        <look.Icon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-sm">{e.title.replace(/^(?:\p{Extended_Pictographic}\s|[A-Z][\w %]{1,30} · )/u, "")}</span>
                        <span className="font-mono text-xs text-muted">
                          {formatTime(e.created_at)} ·{" "}
                          {e.delivered ? <span className="text-ok-text">sent</span> : <span>{e.delivery_error === "No webhook set" ? "shown here only" : `not sent: ${e.delivery_error}`}</span>}
                        </span>
                        {e.report_id && (
                          <Link href={`/${project.slug}/investigator/${e.report_id}`} className="mt-1 w-fit text-sm text-accent underline-offset-4 hover:underline">
                            See what broke
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </>
      )}
    </section>
  );
}
