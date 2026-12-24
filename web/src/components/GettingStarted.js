"use client";

// Shown on an empty project's Overview: three steps from "new project" to "first trace".
// Step 3 checks every few seconds and opens the dashboard as soon as a trace arrives.
import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Check, Copy, KeyRound, LoaderCircle, Plus, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { can } from "./ProjectShell";
import { ErrorNote } from "./brand";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

const API = "https://tracewise-api-ten.vercel.app";

const JS = `npm install tracewise-js

import { createTracewise } from "tracewise-js";
const tw = createTracewise({ apiKey: process.env.TRACEWISE_API_KEY });

await tw.trace("my_feature", (span) =>
  span.attempt("gemini-3.8-flash", () => callModel(prompt), { provider: "gemini" }));
await tw.flush(); // on Vercel / serverless`;

const curl = (key) => `curl -X POST ${API}/v1/ingest/traces \\
  -H "Authorization: Bearer ${key || "$TRACEWISE_API_KEY"}" \\
  -H "Content-Type: application/json" \\
  -d '{"traces":[{"id":"${"00000000-0000-4000-8000-000000000001"}","name":"hello","status":"success",
       "startedAt":"${new Date().toISOString().slice(0, 19)}Z","latencyMs":420,"finalModel":"my-model"}]}'`;

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {done ? "Copied" : "Copy"}
    </Button>
  );
}

function Step({ n, done, active, title, children }) {
  return (
    <li className={cn("tw-edge flex gap-4 rounded-2xl border p-5 transition", active ? "border-accent/60 bg-accent/5" : "border-line bg-card-2")}>
      <span
        className={cn(
          "flex size-9 flex-none items-center justify-center rounded-full font-mono text-sm font-semibold",
          done ? "bg-ok text-[#04210f]" : active ? "bg-accent text-accent-ink" : "bg-card text-muted",
        )}
      >
        {done ? <Check className="size-4" aria-hidden="true" /> : n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <span className="font-medium">{title}</span>
        {children}
      </div>
    </li>
  );
}

export default function GettingStarted({ project, onSeed, seeding, onFirstTrace }) {
  const [keys, setKeys] = useState(null);
  const [newKey, setNewKey] = useState(null);
  const [lang, setLang] = useState("js");
  const [error, setError] = useState("");
  const canEdit = can(project, "member");

  useEffect(() => {
    let cancelled = false;
    api(`/v1/projects/${project.id}/keys`)
      .then((b) => !cancelled && setKeys(b.keys.filter((k) => !k.revoked_at)))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [project]);

  // Step 3: look for the first trace every 4 seconds while this is on screen.
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const { project: p } = await api(`/v1/projects/${project.id}`, { quiet: true });
        if (p.trace_count > 0) {
          clearInterval(timer);
          onFirstTrace();
        }
      } catch {
        // keep trying
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [project, onFirstTrace]);

  async function createKey() {
    setError("");
    try {
      const { key, record } = await api(`/v1/projects/${project.id}/keys`, { method: "POST", body: { name: "First key" } });
      setNewKey(key);
      setKeys((k) => [record, ...(k || [])]);
    } catch (e) {
      setError(e.message);
    }
  }

  const hasKey = Boolean(keys?.length);
  const code = lang === "js" ? JS : curl(newKey);

  return (
    <Card className="tw-rise gap-6" style={{ animationDelay: "0.14s" }}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="font-mono text-xs tracking-[0.08em] text-accent uppercase">Getting started</span>
          <h2 className="mt-1 text-2xl font-semibold tracking-[-0.02em]">Connect {project.name} in three steps</h2>
          <p className="mt-1 text-sm text-muted">Any app, any language, code on GitHub, Bitbucket or anywhere.</p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/docs">
            <BookOpen aria-hidden="true" /> Full docs
          </Link>
        </Button>
      </div>

      <ErrorNote>{error}</ErrorNote>

      <ol className="flex flex-col gap-3">
        <Step n={1} done={hasKey} active={!hasKey} title="Get an API key">
          {newKey ? (
            <div className="tw-fade-in flex flex-wrap items-center gap-3 rounded-xl border border-accent bg-accent/10 p-3">
              <code className="min-w-0 flex-1 font-mono text-sm break-all text-accent">{newKey}</code>
              <CopyButton text={newKey} />
              <span className="w-full text-xs text-muted">Copy it now: it won&apos;t be shown again. Put it in your app&apos;s environment as TRACEWISE_API_KEY.</span>
            </div>
          ) : hasKey ? (
            <span className="flex items-center gap-2 text-sm text-muted">
              <KeyRound className="size-4" aria-hidden="true" /> This project has a key. Lost it? Make a new one in{" "}
              <Link href={`/${project.slug}/settings`} className="text-accent">
                Settings
              </Link>
              .
            </span>
          ) : canEdit ? (
            <Button className="w-fit" onClick={createKey} disabled={keys === null}>
              <Plus aria-hidden="true" /> Create API key
            </Button>
          ) : (
            <span className="text-sm text-muted">Ask a project member or the owner for a key.</span>
          )}
        </Step>

        <Step n={2} active={hasKey} title="Send traces from your app">
          <div className="flex items-center justify-between gap-3">
            <div role="radiogroup" aria-label="Language" className="inline-flex rounded-full border border-line bg-card p-1">
              {[
                ["js", "JavaScript"],
                ["http", "Any language (HTTP)"],
              ].map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={lang === v}
                  onClick={() => setLang(v)}
                  className={cn("min-h-8 rounded-full px-3 text-xs font-medium transition", lang === v ? "bg-pill text-pill-ink" : "text-muted hover:text-text")}
                >
                  {label}
                </button>
              ))}
            </div>
            <CopyButton text={code} />
          </div>
          <pre className="overflow-x-auto rounded-xl bg-card p-4 font-mono text-[12.5px] leading-relaxed">{code}</pre>
        </Step>

        <Step n={3} active={hasKey} title="See your first trace">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-2.5 text-sm text-muted">
              <span className="relative flex size-3">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex size-3 rounded-full bg-accent" />
              </span>
              Waiting for your first trace… this page opens the dashboard when it arrives.
            </span>
            {canEdit && (
              <Button variant="ghost" size="sm" onClick={onSeed} disabled={seeding}>
                {seeding ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />} Or try with demo traces
              </Button>
            )}
          </div>
        </Step>
      </ol>
    </Card>
  );
}
