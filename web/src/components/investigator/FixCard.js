"use client";

// The fix: a better prompt, and how it did against the current one on real calls.
import { useState } from "react";
import Link from "next/link";
import { Check, CircleCheck, Copy, LoaderCircle, Minus, WandSparkles, X } from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatTime } from "@/lib/utils";
import { shortModel } from "@/lib/prompts";
import { can } from "../ProjectShell";
import { ErrorNote } from "../brand";
import { Button } from "../ui/button";
import { Card, CardDescription, CardTitle } from "../ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";

const RESULT = {
  better: { title: "The new prompt did better", text: "You decide: read it, then approve it if you're happy." },
  not_better: { title: "The new prompt didn't do better", text: "It isn't offered, because it didn't win the test without breaking a call that works today." },
  not_reproduced: { title: "The current prompt passed this time", text: "The same calls worked when they were run again. The problem was probably temporary, so changing the prompt wouldn't be a real fix." },
};

function Score({ label, passed, total, good }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-3xl font-semibold tracking-[-0.02em]">
        {passed} <span className="text-lg font-normal text-muted">of {total} passed</span>
      </span>
      <span className="flex gap-1" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < passed ? (good ? "bg-ok" : "bg-muted") : "bg-card-2")} />
        ))}
      </span>
    </div>
  );
}

function Mark({ row, side }) {
  const Icon = !row.counted ? Minus : row[side].pass ? Check : X;
  return (
    <span className={cn("flex items-center gap-1.5 text-sm", !row.counted ? "text-muted" : row[side].pass ? "text-ok-text" : "text-bad-text")}>
      <Icon className="size-4 flex-none" aria-hidden="true" />
      <span className="sm:hidden">{side === "current" ? "Current" : "New"}</span> {!row.counted ? "Not tested" : row[side].pass ? "Passed" : "Failed"}
    </span>
  );
}

const reason = (side) => side.error || side.checks.find((c) => !c.pass)?.reason || (side.checks.some((c) => c.type === "json" && !c.pass) ? "The answer isn't valid JSON." : "");

function CallRow({ row, n, slug }) {
  return (
    <details className="group border-t border-line first:border-t-0">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-6 gap-y-1 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 basis-52 truncate text-sm">
          <span className="text-muted">{row.wasBad ? `Failed call ${n}` : "Working call"}:</span> {row.input}
        </span>
        <span className="sm:w-24">
          <Mark row={row} side="current" />
        </span>
        <span className="sm:w-24">
          <Mark row={row} side="new" />
        </span>
      </summary>
      <div className="grid gap-4 pb-4 md:grid-cols-2">
        {["current", "new"].map((side) => (
          <div key={side} className="flex min-w-0 flex-col gap-2">
            <span className="text-xs text-muted">
              {side === "current" ? "Current prompt" : "New prompt"}
              {reason(row[side]) && `: ${reason(row[side])}`}
            </span>
            <pre className="max-h-60 overflow-auto rounded-2xl bg-card-2 p-3 font-mono text-xs break-words whitespace-pre-wrap">{row[side].text || "No answer"}</pre>
          </div>
        ))}
        <Link href={`/${slug}/traces/${row.traceId}`} className="text-sm text-accent underline-offset-4 hover:underline">
          Open the real call
        </Link>
      </div>
    </details>
  );
}

function CopyPrompt({ text }) {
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
      {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {done ? "Copied" : "Copy new prompt"}
    </Button>
  );
}

const Prompt = ({ text }) => <pre className="max-h-80 overflow-auto rounded-2xl bg-card-2 p-4 font-mono text-[13px] leading-relaxed break-words whitespace-pre-wrap">{text}</pre>;

function Tested({ fix, inv, project, canEdit, onApprove, evalId }) {
  const words = RESULT[fix.result];
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <CardTitle className="leading-snug">{words.title}</CardTitle>
          <CardDescription>{words.text}</CardDescription>
        </div>
        {fix.result === "better" && canEdit && !inv.approved_at && (
          <Button onClick={onApprove}>
            <CircleCheck aria-hidden="true" /> Approve this fix
          </Button>
        )}
      </div>

      {inv.approved_at && (
        <div className="flex flex-col gap-1 rounded-2xl bg-ok/15 p-4 text-sm">
          <span className="font-medium text-ok-text">
            Approved by @{inv.approved_by_login ?? "a former member"}, {formatTime(inv.approved_at)}
          </span>
          <span className="text-muted">
            Now copy the new prompt into your app and give it a new version name, so Prompts → Versions can compare them.
            {evalId && (
              <>
                {" "}
                <Link href={`/${project.slug}/prompts/evals/${evalId}`} className="text-accent underline-offset-4 hover:underline">
                  The test is saved as an eval.
                </Link>
              </>
            )}
          </span>
        </div>
      )}

      <div className="flex flex-col gap-6 sm:flex-row sm:gap-10">
        <Score label="Current prompt" passed={fix.score.current} total={fix.score.total} />
        <Score label="New prompt" passed={fix.score.new} total={fix.score.total} good />
      </div>

      <div className="text-sm">
        <p>{fix.why}</p>
        <p className="mt-2 text-muted">
          An answer passes when it {fix.checks.some((c) => c.type === "json") && "is valid JSON and "}meets this rule: {fix.rule}
        </p>
      </div>

      <Tabs defaultValue="calls">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList aria-label="Fix details" className="tw-no-scrollbar max-w-full overflow-x-auto [&>button]:flex-none [&>button]:whitespace-nowrap max-sm:[&>button]:px-3">
            <TabsTrigger value="calls">Test calls</TabsTrigger>
            <TabsTrigger value="new">New prompt</TabsTrigger>
            <TabsTrigger value="current">Current prompt</TabsTrigger>
          </TabsList>
          {fix.result === "better" && <CopyPrompt text={fix.newPrompt} />}
        </div>
        <TabsContent value="calls">
          <div className="hidden justify-end gap-x-6 text-xs text-muted sm:flex">
            <span className="w-24">Current</span>
            <span className="w-24">New</span>
          </div>
          {fix.rows.map((row, i) => (
            <CallRow key={row.traceId} row={row} n={i + 1} slug={project.slug} />
          ))}
        </TabsContent>
        <TabsContent value="new" className="flex flex-col gap-3">
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted marker:text-accent">
            {fix.changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <Prompt text={fix.newPrompt} />
        </TabsContent>
        <TabsContent value="current">
          <Prompt text={fix.currentPrompt} />
        </TabsContent>
      </Tabs>
      <p className="text-xs text-muted">
        Tested on {shortModel(fix.model)} with {fix.score.total} of your real calls. Your app&apos;s own settings (temperature, tools, answer schema) aren&apos;t copied, so try it in your app before you ship it.
      </p>
    </>
  );
}

export default function FixCard({ project, inv, fixes, onChange }) {
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [evalId, setEvalId] = useState(null);
  const { fix, verdict } = inv;
  const canEdit = can(project, "member");
  if (!verdict.promptCanHelp) return null;
  const url = `/v1/projects/${project.id}/investigations/${inv.id}`;

  async function run(path) {
    setError("");
    try {
      const body = await api(`${url}/${path}`, { method: "POST" });
      await onChange();
      return body;
    } catch (e) {
      setError(e.message);
      return null;
    }
  }

  if (fix && RESULT[fix.result]) {
    return (
      <Card className="tw-rise gap-6 p-6 sm:p-8">
        <ErrorNote>{error}</ErrorNote>
        <Tested fix={fix} inv={inv} project={project} canEdit={canEdit} evalId={evalId} onApprove={async () => setEvalId((await run("approve"))?.evalId ?? null)} />
      </Card>
    );
  }

  const noMore = inv.fix_tries >= fixes.triesPerReport || fixes.usedToday >= fixes.limitPerDay;
  return (
    <Card className="tw-rise gap-4" style={{ animationDelay: "0.1s" }}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <CardTitle className="leading-snug">Suggest a fix and test it</CardTitle>
          <CardDescription>Writes a better prompt, then runs the current and the new one on up to 4 of your real calls. You see the score before you decide.</CardDescription>
        </div>
        {canEdit && fixes.ready && fixes.allowed && !noMore && (
          <Button
            disabled={working}
            onClick={async () => {
              setWorking(true);
              await run("fix");
              setWorking(false);
            }}
          >
            {working ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <WandSparkles aria-hidden="true" />} {fix ? "Try again" : "Suggest a fix"}
          </Button>
        )}
      </div>
      <ErrorNote>{error}</ErrorNote>
      {working && <p className="text-sm text-muted" role="status">Writing a prompt and testing it on your calls. This can take a minute or two; the result is saved if you leave this page.</p>}
      {!working && fix && (
        <p className="text-sm text-muted">
          The last try didn&apos;t finish: {fix.reason} {fix.why}
        </p>
      )}
      {!fixes.ready ? (
        <p className="text-sm text-muted">This server has no AI key, so fixes are switched off.</p>
      ) : !fixes.allowed ? (
        <p className="text-sm text-muted">
          The project&apos;s owner has to allow it first, because it sends up to 4 saved calls to Groq or Google.{" "}
          <Link href={`/${project.slug}/investigator`} className="text-accent underline-offset-4 hover:underline">
            Open the setting
          </Link>
        </p>
      ) : (
        noMore && !working && <p className="text-sm text-muted">{fixes.usedToday >= fixes.limitPerDay ? "Today's free fixes are used up. Try again tomorrow." : "This report has used its tries. Start a new investigation to try again."}</p>
      )}
    </Card>
  );
}
