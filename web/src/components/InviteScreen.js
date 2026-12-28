"use client";

// "/invite/<token>": "Krishna invited you to join Career OS as a viewer."
// Opening it lets nobody in. It sends a request, and the owner approves each person.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, CircleX, Clock, UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import { Brand, ErrorNote } from "./brand";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Skeleton } from "./ui/skeleton";
import SignInButton from "./SignInButton";
import { ROLES } from "./TeamScreen";

const CLOSED = {
  used: "This invite link has already been used.",
  revoked: "This invite link was cancelled.",
  expired: "This invite link has expired.",
};

const ANSWERED = {
  declined: "The owner declined your request.",
  approved: "You're no longer in this project. Ask the owner for a new link.",
};

export default function InviteScreen() {
  const { token } = useParams();
  const [state, setState] = useState({ loading: true });
  const [error, setError] = useState("");

  const load = useCallback(() => api(`/v1/invites/${token}`).then(({ invite }) => ({ invite })), [token]);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((next) => !cancelled && setState(next))
      .catch((e) => !cancelled && setState({ signedOut: e.status === 401, notFound: e.status !== 401 }));
    return () => {
      cancelled = true;
    };
  }, [load]);

  // While the owner decides, look again every 10 seconds, so the page opens up by itself.
  const waiting = state.invite?.request === "waiting" && !state.invite.alreadyMember;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => document.visibilityState === "visible" && load().then(setState).catch(() => {}), 10_000);
    return () => clearInterval(timer);
  }, [waiting, load]);

  async function ask() {
    setError("");
    try {
      await api(`/v1/invites/${token}/request`, { method: "POST" });
      setState(await load());
    } catch (e) {
      setError(e.message);
    }
  }

  const inv = state.invite;
  const role = inv && ROLES[inv.role];

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-8 px-6 py-16">
      <div className="tw-rise">
        <Brand />
      </div>
      <Card className="tw-rise gap-5 p-8" style={{ animationDelay: "0.08s" }}>
        {state.loading ? (
          <>
            <Skeleton className="h-12 w-12 rounded-full" />
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-11 w-40 rounded-full" />
          </>
        ) : state.signedOut ? (
          <>
            <span className="flex size-12 items-center justify-center rounded-full bg-accent/15 text-accent">
              <UserPlus className="size-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em]">You&apos;ve been invited to a Tracewise project</h1>
              <p className="mt-2 text-sm text-muted">Sign in to see the invite and ask to join.</p>
            </div>
            <SignInButton next={`/invite/${token}`} />
          </>
        ) : state.notFound ? (
          <>
            <CircleX className="size-10 text-bad-text" aria-hidden="true" />
            <h1 className="text-2xl font-semibold">This invite link isn&apos;t valid</h1>
            <p className="text-sm text-muted">Check that you copied the whole link, or ask for a new one.</p>
            <Button variant="outline" asChild className="w-fit">
              <Link href="/app">Go to your projects</Link>
            </Button>
          </>
        ) : (
          <>
            <span className="flex size-12 items-center justify-center rounded-full bg-accent/15 text-accent">
              <role.Icon className="size-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em]">
                {inv.invitedBy ? `@${inv.invitedBy} invited you` : "You're invited"} to join <span className="text-accent">{inv.project.name}</span>
              </h1>
              <p className="mt-2 text-sm text-muted">
                as a <strong className="font-medium text-text">{role.label.toLowerCase()}</strong>: {role.can.toLowerCase()}.
              </p>
            </div>
            <ErrorNote>{inv.alreadyMember || waiting ? null : inv.request ? ANSWERED[inv.request] : CLOSED[inv.state]}</ErrorNote>
            <ErrorNote>{error}</ErrorNote>
            {inv.alreadyMember ? (
              <Button asChild className="w-fit">
                <Link href={`/${inv.project.slug}`}>
                  You&apos;re already in. Open it <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : waiting ? (
              <p className="flex items-start gap-3 rounded-2xl border border-line bg-card-2 p-4 text-sm" role="status">
                <Clock className="mt-0.5 size-4 flex-none text-accent" aria-hidden="true" />
                <span>
                  <strong className="font-medium">Waiting for the owner to approve you.</strong>{" "}
                  <span className="text-muted">You can close this page. We&apos;ll email you when you&apos;re in.</span>
                </span>
              </p>
            ) : inv.state === "open" && !inv.request ? (
              <>
                <Button onClick={ask} className="w-fit">
                  <UserPlus aria-hidden="true" /> Ask to join
                </Button>
                <p className="text-xs text-muted">The owner sees your name and email address, and decides.</p>
              </>
            ) : (
              <Button variant="outline" asChild className="w-fit">
                <Link href="/app">Go to your projects</Link>
              </Button>
            )}
          </>
        )}
      </Card>
    </main>
  );
}
