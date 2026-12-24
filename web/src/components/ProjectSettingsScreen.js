"use client";

// "/<project>/settings": API keys, how to connect your app, how long to keep traces, rename, delete.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Check, Code, Copy, Hourglass, KeyRound, Plus, Save, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { can, useProject } from "./ProjectShell";
import ConfirmButton from "./ConfirmButton";
import { ErrorNote } from "./brand";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Segmented } from "./ui/controls";
import { Input, Label } from "./ui/input";
import { Skeleton } from "./ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

const SNIPPET = `import { createTracewise } from "tracewise-js";

const tw = createTracewise({ apiKey: process.env.TRACEWISE_API_KEY });

const answer = await tw.trace("roadmap_draft", async (span) => {
  span.setInput({ prompt });
  for (const model of ["gemini-3.8-flash", "gemini-3.7-flash"]) {
    try {
      return await span.attempt(model, () => callModel(model, prompt), { provider: "gemini" });
    } catch {} // try the next model
  }
  throw new Error("All models failed");
});

await tw.flush(); // on serverless (Vercel), before you respond`;

function useCopy() {
  const [copied, setCopied] = useState(null);
  return [
    copied,
    async (text, which = true) => {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied(null), 1500);
    },
  ];
}

// How long traces are kept. The daily job deletes anything older.
function Retention({ project, isOwner, onSaved }) {
  const [days, setDays] = useState(null); // null = not changed yet
  const [error, setError] = useState("");
  const current = project.retention_days;
  const chosen = days ?? current;
  const save = async () => {
    setError("");
    try {
      await api(`/v1/projects/${project.id}/retention`, { method: "PUT", body: { days: chosen } });
      await onSaved();
      setDays(null);
    } catch (e) {
      setError(e.message);
    }
  };
  const shorter = chosen < current;
  const button = (
    <Button variant={chosen === current ? "secondary" : "default"} disabled={chosen === current} onClick={shorter ? undefined : save}>
      <Save aria-hidden="true" /> Save
    </Button>
  );
  return (
    <Card className="tw-rise gap-4" style={{ animationDelay: "0.18s" }}>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Hourglass className="size-5 text-accent" aria-hidden="true" /> Keep traces for
          </CardTitle>
          <CardDescription>
            Older traces, Lab runs and eval runs are deleted every night. Shorter keeps less of your users&apos; data around; longer lets you compare
            further back.
          </CardDescription>
        </div>
      </CardHeader>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Keep traces for"
          disabled={!isOwner}
          value={chosen}
          onChange={setDays}
          options={[
            { value: 7, label: "7 days" },
            { value: 30, label: "30 days" },
            { value: 90, label: "90 days" },
          ]}
        />
        {isOwner &&
          (shorter ? (
            <ConfirmButton
              title={`Keep traces for only ${chosen} days?`}
              description={`Tonight, traces older than ${chosen} days are deleted for good. This can't be undone.`}
              confirmLabel={`Keep ${chosen} days`}
              onConfirm={save}
            >
              {button}
            </ConfirmButton>
          ) : (
            button
          ))}
        {!isOwner && <span className="text-xs text-muted">Only the owner can change this.</span>}
      </div>
      <ErrorNote>{error}</ErrorNote>
    </Card>
  );
}

export default function ProjectSettingsScreen() {
  const router = useRouter();
  const { project, reload } = useProject();
  const [draftName, setName] = useState(null); // null = not edited yet
  const [keys, setKeys] = useState(null);
  const [keyName, setKeyName] = useState("");
  const [newKey, setNewKey] = useState(null); // the full key, shown once
  const [copied, copy] = useCopy();
  const [error, setError] = useState("");

  useEffect(() => {
    if (!project) return;
    api(`/v1/projects/${project.id}/keys`)
      .then((b) => setKeys(b.keys))
      .catch((e) => setError(e.message));
  }, [project]);

  async function run(fn) {
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    }
  }

  const rename = (e) => {
    e.preventDefault();
    run(async () => {
      await api(`/v1/projects/${project.id}`, { method: "PATCH", body: { name: draftName ?? project.name } });
      await reload();
      setName(null);
    });
  };

  const createKey = (e) => {
    e.preventDefault();
    run(async () => {
      const { key, record } = await api(`/v1/projects/${project.id}/keys`, { method: "POST", body: { name: keyName } });
      setNewKey(key);
      setKeys((list) => [record, ...list]);
      setKeyName("");
    });
  };

  const revoke = (keyId) =>
    run(async () => {
      const { record } = await api(`/v1/projects/${project.id}/keys/${keyId}`, { method: "DELETE" });
      setKeys((list) => list.map((k) => (k.id === keyId ? record : k)));
    });

  const remove = () =>
    run(async () => {
      await api(`/v1/projects/${project.id}`, { method: "DELETE" });
      router.replace("/app");
    });

  if (!project) return <Skeleton className="h-64 rounded-3xl" />;
  const canKeys = can(project, "member");
  const isOwner = can(project, "owner");
  const name = draftName ?? project.name;

  return (
    <section className="flex flex-col gap-5">
      <ErrorNote>{error}</ErrorNote>

      <Card className="tw-rise" style={{ animationDelay: "0.1s" }}>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-5 text-accent" aria-hidden="true" /> API keys
            </CardTitle>
            <CardDescription>Your app sends traces with one of these keys. Tracewise only stores a scrambled (hashed) copy.</CardDescription>
          </div>
        </CardHeader>

        {newKey && (
          <div className="tw-fade-in flex flex-wrap items-center gap-4 rounded-2xl border border-accent bg-accent/10 p-4">
            <ShieldCheck className="size-5 shrink-0 text-accent" aria-hidden="true" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-sm font-medium">Copy this key now. It won&apos;t be shown again.</span>
              <code className="font-mono text-sm break-all text-accent">{newKey}</code>
            </div>
            <Button onClick={() => copy(newKey, "key")}>
              {copied === "key" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied === "key" ? "Copied" : "Copy"}
            </Button>
          </div>
        )}

        {!canKeys && <p className="rounded-2xl bg-card-2 px-4 py-3 text-sm text-muted">You&apos;re a viewer, so you can see keys but not create or revoke them.</p>}
        {canKeys && (
        <form onSubmit={createKey} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor="key-name">Key name</Label>
            <Input id="key-name" placeholder="e.g. Production" value={keyName} maxLength={40} onChange={(e) => setKeyName(e.target.value)} />
          </div>
          <Button type="submit" disabled={!keyName.trim()}>
            <Plus aria-hidden="true" /> Create key
          </Button>
        </form>
        )}

        {keys === null ? (
          <Skeleton className="h-24" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead>Key</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last used</TableHead>
                <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-6 text-center text-muted">No keys yet.</TableCell>
                </TableRow>
              )}
              {keys.map((k) => (
                <TableRow key={k.id}>
                  <TableCell className="font-medium">{k.name}</TableCell>
                  <TableCell className="font-mono text-muted">tw_live_••••{k.key_last4}</TableCell>
                  <TableCell className="font-mono">{formatDate(k.created_at)}</TableCell>
                  <TableCell>
                    {k.revoked_at ? <Badge variant="destructive"><Ban aria-hidden="true" /> Revoked</Badge> : <span className="font-mono text-muted">{formatDate(k.last_used_at)}</span>}
                  </TableCell>
                  <TableCell className="text-right">
                    {!k.revoked_at && canKeys && (
                      <ConfirmButton
                        title={`Revoke "${k.name}"?`}
                        description="Apps using this key will stop sending traces straight away. You can't turn a revoked key back on."
                        confirmLabel="Revoke key"
                        onConfirm={() => revoke(k.id)}
                      >
                        <Button variant="destructive" size="sm">
                          <Ban aria-hidden="true" /> Revoke
                        </Button>
                      </ConfirmButton>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card className="tw-rise" style={{ animationDelay: "0.15s" }}>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <Code className="size-5 text-accent" aria-hidden="true" /> Connect your app
            </CardTitle>
            <CardDescription>
              Add the <code className="font-mono">tracewise-js</code> SDK (in the repo&apos;s <code className="font-mono">packages/sdk</code>), put your key in{" "}
              <code className="font-mono">TRACEWISE_API_KEY</code>, and wrap each AI call. Wrap every model you try, so fallbacks show up.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => copy(SNIPPET, "code")}>
            {copied === "code" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {copied === "code" ? "Copied" : "Copy code"}
          </Button>
        </CardHeader>
        <pre className="overflow-x-auto rounded-2xl bg-card-2 p-4 font-mono text-[13px] leading-relaxed">{SNIPPET}</pre>
      </Card>

      <Retention project={project} isOwner={isOwner} onSaved={reload} />

      {isOwner && (
      <Card className="tw-rise" style={{ animationDelay: "0.2s" }}>
        <form onSubmit={rename} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor="project-name">Project name</Label>
            <Input id="project-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </div>
          <Button type="submit" variant="secondary" disabled={!name.trim() || name.trim() === project.name}>
            <Save aria-hidden="true" /> Save name
          </Button>
        </form>
      </Card>
      )}

      {isOwner && (
      <Card className="tw-rise flex-row flex-wrap items-center border-bad/60" style={{ animationDelay: "0.25s" }}>
        <TriangleAlert className="size-5 text-bad-text" aria-hidden="true" />
        <div className="flex flex-1 flex-col gap-1">
          <span className="font-medium text-bad-text">Delete project</span>
          <span className="text-sm text-muted">Deletes all its keys and traces. This can&apos;t be undone.</span>
        </div>
        <ConfirmButton
          title={`Delete "${project.name}"?`}
          description="All its API keys and traces are deleted too. This can't be undone."
          confirmLabel="Delete project"
          onConfirm={remove}
        >
          <Button variant="destructive">
            <Trash2 aria-hidden="true" /> Delete…
          </Button>
        </ConfirmButton>
      </Card>
      )}
    </section>
  );
}
