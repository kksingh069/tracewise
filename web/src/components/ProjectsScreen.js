"use client";

// "/app": your projects, and a form to create one.
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useSession } from "./useSession";
import AppHeader from "./AppHeader";
import { Button, Card, ErrorNote, TextInput } from "./ui";

const LIMIT = 3;

export default function ProjectsScreen() {
  const { user, signOut } = useSession();
  const [projects, setProjects] = useState(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    api("/v1/projects").then((b) => setProjects(b.projects)).catch((e) => setError(e.message));
  }, [user]);

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { project } = await api("/v1/projects", { method: "POST", body: { name } });
      setProjects((list) => [...list, project]);
      setName("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const full = projects && projects.length >= LIMIT;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-6 py-10">
      <AppHeader user={user} onSignOut={signOut} />

      <section className="tw-rise flex flex-col gap-2" style={{ animationDelay: "0.05s" }}>
        <h1 className="text-4xl font-semibold tracking-[-0.03em]">Your projects</h1>
        <p className="text-muted">A project is one app you want to trace, like Career OS. The free plan allows {LIMIT}.</p>
      </section>

      {projects === null ? (
        <p className="text-muted">Loading…</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {projects.map((p, i) => (
            <Link key={p.id} href={`/app/projects/${p.id}`} className="tw-rise" style={{ animationDelay: `${0.1 + i * 0.06}s` }}>
              <Card className="flex h-full flex-col gap-3">
                <span className="text-lg font-medium">{p.name}</span>
                <span className="font-mono text-xs text-muted">
                  {p.active_keys} active key{p.active_keys === 1 ? "" : "s"} · keeps traces {p.retention_days} days
                </span>
                <span className="mt-auto text-sm text-accent">Open settings →</span>
              </Card>
            </Link>
          ))}
          {projects.length === 0 && (
            <Card className="tw-rise sm:col-span-2 text-muted">No projects yet. Create your first one below.</Card>
          )}
        </div>
      )}

      <Card className="tw-rise" style={{ animationDelay: "0.2s" }}>
        <form onSubmit={create} className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <TextInput
            label="New project"
            placeholder="e.g. Career OS"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            className="flex-1"
            disabled={full}
          />
          <Button type="submit" variant="primary" disabled={busy || !name.trim() || full}>
            {busy ? "Creating…" : "Create project"}
          </Button>
        </form>
        {full && <p className="mt-3 text-sm text-muted">You&apos;ve reached the free plan&apos;s {LIMIT} projects.</p>}
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      </Card>
    </main>
  );
}
