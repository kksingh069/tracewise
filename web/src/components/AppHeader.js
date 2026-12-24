"use client";

import Link from "next/link";
import { LogOut, ShieldCheck } from "lucide-react";
import { Brand } from "./brand";
import { Button } from "./ui/button";
import ThemeToggle from "./ThemeToggle";

// Top bar on signed-in pages: logo, who you are, sign out.
export default function AppHeader({ user, onSignOut }) {
  return (
    <header className="tw-rise flex items-center justify-between gap-4">
      <Brand href="/app" />
      {user && (
        <div className="flex items-center gap-2 sm:gap-3">
          {user.isAdmin && (
            <Link
              href="/app/admin"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm transition hover:border-accent/60 hover:text-accent"
            >
              <ShieldCheck className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}
          <ThemeToggle />
          {user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.avatarUrl} alt="" width="36" height="36" className="size-9 rounded-full ring-2 ring-line" />
          ) : (
            <span className="flex size-9 items-center justify-center rounded-full bg-pill text-sm font-semibold text-pill-ink">
              {user.login.slice(0, 2).toUpperCase()}
            </span>
          )}
          <span className="hidden text-sm sm:inline">{user.name || user.login}</span>
          <Button variant="outline" size="sm" onClick={onSignOut} aria-label="Sign out">
            <LogOut aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </Button>
        </div>
      )}
    </header>
  );
}
