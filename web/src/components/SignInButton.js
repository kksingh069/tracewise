"use client";

// "Sign in with GitHub". If the address has ?next=/invite/…, you come back there after signing in.
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { signInUrl } from "@/lib/api";
import { GitHubIcon } from "./brand";

export default function SignInButton({ next: forced }) {
  const fromAddress = useSearchParams().get("next");
  const next = forced || fromAddress;
  return (
    <a
      href={signInUrl(next)}
      className="group inline-flex min-h-12 items-center gap-3 rounded-full bg-pill px-6 text-[15px] font-medium text-pill-ink transition active:scale-[0.97]"
    >
      <GitHubIcon />
      Sign in with GitHub
      <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden="true" />
    </a>
  );
}
