"use client";

// Sign-in buttons: GitHub always, Google once it's set up on the server (/auth/providers).
// If you're already signed in, one "Open dashboard" button instead.
// If the address has ?next=/invite/…, you come back there after signing in.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, LayoutDashboard } from "lucide-react";
import { API_BASE, api, signInUrl } from "@/lib/api";
import { cn } from "@/lib/utils";
import { GitHubIcon } from "./brand";

export function GoogleIcon({ className = "size-[18px]" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3a7.2 7.2 0 0 1-10.8-3.8h-4v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.2 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.2 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8z" />
    </svg>
  );
}

const googleUrl = (next) => signInUrl(next).replace(`${API_BASE}/auth/github`, `${API_BASE}/auth/google`);

export default function SignInButton({ next: forced, size = "lg", tone = "pill" }) {
  const fromAddress = useSearchParams().get("next");
  const next = forced || fromAddress;
  const [state, setState] = useState({ providers: { github: true, google: false }, signedIn: false });

  useEffect(() => {
    let cancelled = false;
    Promise.all([api("/auth/providers").catch(() => null), api("/v1/me").then(() => true).catch(() => false)]).then(([p, signedIn]) => {
      if (!cancelled) setState({ providers: p || { github: true, google: false }, signedIn });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const big = size === "lg";
  const base = cn(
    "group inline-flex items-center gap-3 rounded-full font-medium transition active:scale-[0.97]",
    big ? "min-h-13 px-6 text-[15px]" : "min-h-11 px-5 text-sm",
  );
  const solid = tone === "ink" ? "bg-[#170800] text-white" : "bg-pill text-pill-ink";

  if (state.signedIn && !forced) {
    return (
      <Link href={next || "/app"} className={cn(base, solid)}>
        <LayoutDashboard className="size-[18px]" aria-hidden="true" /> Open dashboard
        <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden="true" />
      </Link>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <a href={signInUrl(next)} className={cn(base, solid)}>
        <GitHubIcon />
        {big ? "Sign in with GitHub" : "GitHub"}
        <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden="true" />
      </a>
      {state.providers.google && (
        <a href={googleUrl(next)} className={cn(base, "tw-edge border border-line bg-card text-text hover:border-muted")}>
          <GoogleIcon />
          {big ? "Continue with Google" : "Google"}
        </a>
      )}
    </div>
  );
}
