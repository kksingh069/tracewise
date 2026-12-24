"use client";

// Asks the backend's /health route if it is up, and shows the answer.
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const LABELS = {
  loading: { text: "Checking…", tone: "muted" },
  connected: { text: "Connected", tone: "ok" },
  not_configured: { text: "Not set up yet", tone: "warn" },
  unreachable: { text: "Can't reach it", tone: "bad" },
  down: { text: "API is not running", tone: "bad" },
};

const TONES = {
  ok: "bg-ok/15 text-ok-text",
  warn: "bg-accent/15 text-accent",
  bad: "bg-bad/15 text-bad-text",
  muted: "bg-card-2 text-muted",
};

function Row({ name, detail, state, delay }) {
  const label = LABELS[state];
  return (
    <div
      className="tw-rise flex items-center gap-4 rounded-2xl bg-card-2 px-5 py-4"
      style={{ animationDelay: `${delay}s` }}
    >
      <span className="flex flex-1 flex-col gap-1">
        <span className="text-[15px] font-medium">{name}</span>
        <span className="font-mono text-xs text-muted">{detail}</span>
      </span>
      <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${TONES[label.tone]}`}>
        <span className={`size-1.5 rounded-full bg-current ${state === "loading" ? "tw-live" : ""}`} />
        {label.text}
      </span>
    </div>
  );
}

export default function ApiStatus({ compact = false }) {
  const [health, setHealth] = useState({ api: "loading", database: "loading", ms: null });

  useEffect(() => {
    let cancelled = false;
    api("/health")
      .then((h) => !cancelled && setHealth({ api: "connected", database: h.database, ms: h.dbLatencyMs ?? null }))
      .catch((err) => {
        if (cancelled) return;
        // 503 = API is up but the database is not reachable.
        if (err.status === 503) setHealth({ api: "connected", database: "unreachable", ms: null });
        else setHealth({ api: "down", database: "loading", ms: null });
      });
    return () => { cancelled = true; };
  }, []);

  // One small "All systems working" pill, for the footer.
  if (compact) {
    const ok = health.api === "connected" && health.database === "connected";
    const loading = health.api === "loading" || health.database === "loading";
    return (
      <span className="inline-flex items-center gap-2 text-xs">
        <span className={`size-1.5 rounded-full ${loading ? "tw-live bg-muted" : ok ? "bg-ok" : "bg-bad"}`} />
        {loading ? "Checking status…" : ok ? "All systems working" : "Something is down"}
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Row name="Web app" detail="Next.js · this page" state="connected" delay={0.15} />
      <Row name="API" detail="/api/health → backend" state={health.api} delay={0.23} />
      <Row
        name="Database"
        detail={health.ms != null ? `Neon Postgres · ${health.ms} ms` : "Neon Postgres"}
        state={health.api === "down" ? "down" : health.database}
        delay={0.31}
      />
    </div>
  );
}
