"use client";

// "/app/projects/[id]": rename the project, manage its API keys, delete it.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useSession } from "./useSession";
import AppHeader from "./AppHeader";
import { Button, Card, ErrorNote, TextInput } from "./ui";

function date(value) {
  return value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";
}

export default function ProjectSettingsScreen() {
  const { id } = useParams();
  const router = useRouter();
  const { user, signOut } = useSession();
  const [project, setProject] = useState(null);
  const [name, setName] = useState("");
  const [keys, setKeys] = useState([]);
  const [keyName, setKeyName] = useState("");
  const [newKey, setNewKey] = useState(null); // the full key, shown once
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    // There's no "get one project" route yet, so we find it in the list.
    api("/v1/projects")
      .then(({ projects }) => {
        const p = projects.find((x) => String(x.id) === String(id));
        if (!p) return router.replace("/app");
        setProject(p);
        setName(p.name);
        return api(`/v1/projects/${id}/keys`).then((b) => setKeys(b.keys));
      })
      .catch((e) => setError(e.message));
  }, [user, id, router]);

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
    run(async () => setProject((await api(`/v1/projects/${id}`, { method: "PATCH", body: { name } })).project));
  };

  const createKey = (e) => {
    e.preventDefault();
    run(async () => {
      const { key, record } = await api(`/v1/projects/${id}/keys`, { method: "POST", body: { name: keyName } });
      setNewKey(key);
      setCopied(false);
      setKeys((list) => [record, ...list]);
      setKeyName("");
    });
  };

  const revoke = (keyId) =>
    run(async () => {
      if (!window.confirm("Revoke this key? Apps using it will stop sending traces.")) return;
      const { record } = await api(`/v1/projects/${id}/keys/${keyId}`, { method: "DELETE" });
      setKeys((list) => list.map((k) => (k.id === keyId ? record : k)));
    });

  const remove = () =>
    run(async () => {
      if (!window.confirm(`Delete "${project.name}"? Its keys and traces are deleted too. This can't be undone.`)) return;
      await api(`/v1/projects/${id}`, { method: "DELETE" });
      router.replace("/app");
    });

  async function copy() {
    await navigator.clipboard.writeText(newKey);
    setCopied(true);
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-6 py-10">
      <AppHeader user={user} onSignOut={signOut} />
      <Link href="/app" className="-mb-4 text-sm text-muted">← All projects</Link>

      {!project ? (
        <p className="text-muted">Loading…</p>
      ) : (
        <>
          <h1 className="tw-rise text-4xl font-semibold tracking-[-0.03em]">{project.name}</h1>
          <ErrorNote>{error}</ErrorNote>

          <Card className="tw-rise flex flex-col gap-5" style={{ animationDelay: "0.05s" }}>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-medium">API keys</h2>
              <p className="text-sm text-muted">Your app sends traces with one of these keys. We only store a scrambled (hashed) copy.</p>
            </div>

            {newKey && (
              <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-accent bg-accent/10 p-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-sm font-medium">Copy this key now. It won&apos;t be shown again.</span>
                  <code className="break-all font-mono text-sm text-accent">{newKey}</code>
                </div>
                <Button onClick={copy}>{copied ? "Copied ✓" : "Copy"}</Button>
              </div>
            )}

            <form onSubmit={createKey} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <TextInput label="Key name" placeholder="e.g. Production" value={keyName} maxLength={40} onChange={(e) => setKeyName(e.target.value)} className="flex-1" />
              <Button type="submit" variant="primary" disabled={!keyName.trim()}>Create key</Button>
            </form>

            <div className="overflow-x-auto rounded-2xl border border-line">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Name</th>
                    <th scope="col" className="px-4 py-3 font-medium">Key</th>
                    <th scope="col" className="px-4 py-3 font-medium">Created</th>
                    <th scope="col" className="px-4 py-3 font-medium">Last used</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {keys.length === 0 && (
                    <tr><td colSpan={5} className="border-t border-line px-4 py-6 text-center text-muted">No keys yet.</td></tr>
                  )}
                  {keys.map((k) => (
                    <tr key={k.id} className="border-t border-line">
                      <td className="px-4 py-3 font-medium">{k.name}</td>
                      <td className="px-4 py-3 font-mono text-muted">tw_live_••••{k.key_last4}</td>
                      <td className="px-4 py-3 font-mono">{date(k.created_at)}</td>
                      <td className="px-4 py-3 text-muted">{k.revoked_at ? <span className="rounded-full bg-bad/15 px-2 py-0.5 text-xs text-bad-text">Revoked</span> : date(k.last_used_at)}</td>
                      <td className="px-4 py-3 text-right">
                        {!k.revoked_at && <Button variant="danger" className="min-h-9 px-4" onClick={() => revoke(k.id)}>Revoke</Button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="tw-rise" style={{ animationDelay: "0.1s" }}>
            <form onSubmit={rename} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <TextInput label="Project name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="flex-1" />
              <Button type="submit" disabled={!name.trim() || name.trim() === project.name}>Save name</Button>
            </form>
          </Card>

          <Card className="tw-rise flex flex-wrap items-center gap-4 border-bad/60" style={{ animationDelay: "0.15s" }}>
            <div className="flex flex-1 flex-col gap-1">
              <span className="font-medium text-bad-text">Delete project</span>
              <span className="text-sm text-muted">Deletes all its keys and traces. This can&apos;t be undone.</span>
            </div>
            <Button variant="danger" onClick={remove}>Delete…</Button>
          </Card>
        </>
      )}
    </main>
  );
}
