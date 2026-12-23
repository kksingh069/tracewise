"use client";

// "/invite/<token>": "Krishna invited you to join Career OS as a viewer."
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowRight, CircleX, LoaderCircle, UserPlus } from "lucide-react";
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

export default function InviteScreen() {
  const { token } = useParams();
  const router = useRouter();
  const [state, setState] = useState({ loading: true });
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api(`/v1/invites/${token}`)
      .then(({ invite }) => !cancelled && setState({ invite }))
      .catch((e) => !cancelled && setState({ signedOut: e.status === 401, notFound: e.status !== 401 }));
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function join() {
    setJoining(true);
    setError("");
    try {
      const { project } = await api(`/v1/invites/${token}/accept`, { method: "POST" });
      router.replace(`/${project.slug}`);
    } catch (e) {
      setError(e.message);
      setJoining(false);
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
              <p className="mt-2 text-sm text-muted">Sign in with GitHub to see the invite and join.</p>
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
            <ErrorNote>{inv.alreadyMember ? null : CLOSED[inv.state]}</ErrorNote>
            <ErrorNote>{error}</ErrorNote>
            {inv.alreadyMember ? (
              <Button asChild className="w-fit">
                <Link href={`/${inv.project.slug}`}>
                  You&apos;re already in. Open it <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : inv.state === "open" ? (
              <Button onClick={join} disabled={joining} className="w-fit">
                {joining ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <UserPlus aria-hidden="true" />} Join {inv.project.name}
              </Button>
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
