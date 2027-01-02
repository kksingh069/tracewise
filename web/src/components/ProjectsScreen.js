"use client";

// "/app": your projects, and a form to create one.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, FolderKanban, KeyRound, LoaderCircle, Plus, Users } from "lucide-react";
import { RoleBadge } from "./TeamScreen";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { useSession } from "./useSession";
import AppHeader from "./AppHeader";
import { ErrorNote } from "./brand";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input, Label } from "./ui/input";
import { Skeleton } from "./ui/skeleton";
import Blob from "@/components/Blob";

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

  const full = projects && projects.filter((p) => p.role === "owner").length >= LIMIT;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-10">
      <AppHeader user={user} onSignOut={signOut} />

      <section className="tw-rise flex flex-col gap-2" style={{ animationDelay: "0.05s" }}>
        <h1 className="text-4xl font-semibold tracking-[-0.024em]">Your projects</h1>
        <p className="text-muted">A project is one app you want to trace, like Career OS. The free plan allows {LIMIT}.</p>
      </section>

      {projects === null ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-40 rounded-3xl" />
          <Skeleton className="h-40 rounded-3xl" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p, i) => (
            <Link key={p.id} href={`/${p.slug}`} className="group tw-rise" style={{ animationDelay: `${0.1 + i * 0.06}s` }}>
              <Card className="h-full gap-4 transition group-hover:-translate-y-0.5 group-hover:border-accent/60">
                <span className="flex items-start justify-between">
                  <span className="flex size-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
                    <FolderKanban className="size-5" aria-hidden="true" />
                  </span>
                  <RoleBadge role={p.role} />
                </span>
                <span className="text-lg font-medium">{p.name}</span>
                <span className="flex flex-col gap-1.5 font-mono text-xs text-muted">
                  <span className="flex items-center gap-2">
                    <Activity className="size-3.5" aria-hidden="true" /> {formatNumber(p.trace_count ?? 0)} traces
                  </span>
                  <span className="flex items-center gap-2">
                    <KeyRound className="size-3.5" aria-hidden="true" /> {p.active_keys} active key{p.active_keys === 1 ? "" : "s"}
                  </span>
                  <span className="flex items-center gap-2">
                    <Users className="size-3.5" aria-hidden="true" /> {p.member_count} {p.member_count === 1 ? "person" : "people"} · /{p.slug}
                  </span>
                </span>
                <span className="mt-auto inline-flex items-center gap-1.5 text-sm text-accent">
                  Open <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden="true" />
                </span>
              </Card>
            </Link>
          ))}
          {projects.length === 0 && (
            <Card className="tw-rise flex-row items-center gap-4 text-muted sm:col-span-2 lg:col-span-3">
              <Blob wave delay={0.5} /> No projects yet. Create your first one below.
            </Card>
          )}
        </div>
      )}

      <Card className="tw-rise" style={{ animationDelay: "0.2s" }}>
        <form onSubmit={create} className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor="new-project">New project</Label>
            <Input id="new-project" placeholder="e.g. Career OS" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} disabled={full} />
          </div>
          <Button type="submit" disabled={busy || !name.trim() || full}>
            {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
            {busy ? "Creating…" : "Create project"}
          </Button>
        </form>
        {full && <p className="text-sm text-muted">You&apos;ve reached the free plan&apos;s {LIMIT} projects.</p>}
        <ErrorNote>{error}</ErrorNote>
      </Card>
    </main>
  );
}
