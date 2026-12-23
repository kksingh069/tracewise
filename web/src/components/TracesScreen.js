"use client";

// Traces list: filter by status, search, open one. Loads 50 at a time.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowDown, ChevronRight, Code, LoaderCircle, RefreshCw, Search, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatMs, formatNumber, formatTime } from "@/lib/utils";
import { can, useProject } from "./ProjectShell";
import { STATUS, StatusBadge } from "./traceStatus";
import { ErrorNote } from "./brand";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Skeleton } from "./ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

const FILTERS = ["all", "success", "fallback", "error"];

function AttemptDots({ count, status }) {
  // One dot per model tried: red for the ones that failed, green/orange for the last.
  const n = Math.max(count, 1);
  return (
    <span className="flex items-center gap-1" aria-label={`${n} model${n === 1 ? "" : "s"} tried`}>
      {Array.from({ length: n }, (_, i) => {
        const last = i === n - 1;
        const color = !last ? "bg-bad" : status === "error" ? "bg-bad" : status === "fallback" ? "bg-accent" : "bg-ok";
        return <span key={i} className={cn("size-2 rounded-full", color)} />;
      })}
    </span>
  );
}

export default function TracesScreen() {
  const router = useRouter();
  const { project, reload } = useProject();
  const [status, setStatus] = useState("all");
  // ?q=roadmap_draft opens the list already searched (links from the Overview use this).
  const startQuery = useSearchParams().get("q") || "";
  const [query, setQuery] = useState(startQuery);
  const [search, setSearch] = useState(startQuery);
  const [data, setData] = useState(null); // { traces, nextCursor, counts }
  const [loadingMore, setLoadingMore] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState("");
  const typing = useRef(null);

  // Wait until typing pauses for 300 ms before searching.
  function onType(value) {
    setQuery(value);
    clearTimeout(typing.current);
    typing.current = setTimeout(() => setSearch(value.trim()), 300);
  }

  // Fetches one page of traces. `before` is the cursor from the previous page.
  const fetchPage = useCallback(
    (before) => {
      const qs = new URLSearchParams({ status, limit: "50" });
      if (search) qs.set("q", search);
      if (before) qs.set("before", before);
      return api(`/v1/projects/${project.id}/traces?${qs}`);
    },
    [project, status, search],
  );

  const load = useCallback(() => fetchPage().then((page) => (setData(page), setError(""))), [fetchPage]);

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    fetchPage()
      .then((page) => !cancelled && (setData(page), setError("")))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [project, fetchPage]);

  async function more() {
    setLoadingMore(true);
    try {
      const page = await fetchPage(data.nextCursor);
      setData((prev) => ({ ...page, counts: prev.counts, traces: [...prev.traces, ...page.traces] }));
    } catch (e) {
      setError(e.message);
    }
    setLoadingMore(false);
  }

  async function seed() {
    setSeeding(true);
    setError("");
    try {
      await api(`/v1/projects/${project.id}/demo-traces`, { method: "POST" });
      await Promise.all([load(), reload()]);
    } catch (e) {
      setError(e.message);
    } finally {
      setSeeding(false);
    }
  }

  const counts = data?.counts;
  const empty = counts && counts.all === 0;

  return (
    <section className="flex flex-col gap-5">
      <div className="tw-rise flex flex-wrap items-end justify-between gap-4" style={{ animationDelay: "0.1s" }}>
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.03em]">Traces</h1>
          <p className="mt-1 text-sm text-muted">One row per AI call. Open one to see every model it tried.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => load().catch((e) => setError(e.message))}>
            <RefreshCw aria-hidden="true" /> Refresh
          </Button>
          {!empty && can(project, "member") && (
            <Button variant="outline" size="sm" onClick={seed} disabled={seeding}>
              {seeding ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />} Add demo traces
            </Button>
          )}
        </div>
      </div>

      <ErrorNote>{error}</ErrorNote>

      {empty ? (
        <Card className="tw-rise items-start gap-4 py-10" style={{ animationDelay: "0.14s" }}>
          <span className="flex size-12 items-center justify-center rounded-full bg-accent/15 text-accent">
            <Sparkles className="size-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-xl font-semibold">No traces yet</h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">
              Connect your app with an API key, or add 24 demo traces shaped like Career OS calls (including fallbacks) to see how it works.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={seed} disabled={seeding || !can(project, "member")}>
              {seeding ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />} Add demo traces
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/${project.slug}/settings`}>
                <Code aria-hidden="true" /> Connect your app
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="tw-rise flex flex-wrap items-center gap-3" style={{ animationDelay: "0.14s" }}>
            <div role="group" aria-label="Filter by status" className="tw-edge inline-flex items-center gap-1 rounded-full border border-line bg-card p-1">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStatus(f)}
                  aria-pressed={status === f}
                  className={cn(
                    "inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13px] font-medium transition",
                    status === f ? "bg-pill text-pill-ink" : "text-muted hover:text-text",
                  )}
                >
                  {f === "all" ? "All" : STATUS[f].label}
                  <span className="font-mono text-xs opacity-70">{counts ? formatNumber(counts[f]) : "·"}</span>
                </button>
              ))}
            </div>
            <label className="relative min-w-60 flex-1">
              <span className="sr-only">Search traces</span>
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input value={query} onChange={(e) => onType(e.target.value)} placeholder="Search by name, model or trace ID" className="pl-11" />
            </label>
          </div>

          <div className="tw-rise" style={{ animationDelay: "0.18s" }}>
            {!data ? (
              <div className="flex flex-col gap-2">
                {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12" />)}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Time</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Models tried</TableHead>
                    <TableHead className="text-right">Latency</TableHead>
                    <TableHead className="text-right">Tokens</TableHead>
                    <TableHead><span className="sr-only">Open</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.traces.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="py-10 text-center text-muted">No traces match. Try another filter or search.</TableCell>
                    </TableRow>
                  )}
                  {data.traces.map((t) => {
                    const href = `/${project.slug}/traces/${t.id}`;
                    return (
                      <TableRow key={t.id} className="group cursor-pointer" onClick={() => router.push(href)}>
                        <TableCell className="font-mono text-xs text-muted">{formatTime(t.started_at)}</TableCell>
                        <TableCell>
                          <Link href={href} className="font-mono font-medium hover:text-accent" onClick={(e) => e.stopPropagation()}>
                            {t.name}
                          </Link>
                          {t.prompt_version && <span className="ml-2 rounded-md bg-card-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">{t.prompt_version}</span>}
                        </TableCell>
                        <TableCell><StatusBadge status={t.status} /></TableCell>
                        <TableCell className="font-mono text-xs">{t.final_model || <span className="text-muted">—</span>}</TableCell>
                        <TableCell><AttemptDots count={t.attempt_count} status={t.status} /></TableCell>
                        <TableCell className="text-right font-mono">{formatMs(t.latency_ms)}</TableCell>
                        <TableCell className="text-right font-mono text-muted">
                          {t.tokens_in != null ? formatNumber((t.tokens_in || 0) + (t.tokens_out || 0)) : "—"}
                        </TableCell>
                        <TableCell className="w-8 pr-4 text-right">
                          <ChevronRight className="inline size-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-text" aria-hidden="true" />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>

          {data?.nextCursor && (
            <Button variant="outline" className="self-center" onClick={more} disabled={loadingMore}>
              {loadingMore ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <ArrowDown aria-hidden="true" />} Load more
            </Button>
          )}
        </>
      )}
    </section>
  );
}
