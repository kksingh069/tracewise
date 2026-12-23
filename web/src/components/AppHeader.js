"use client";

import { LogOut } from "lucide-react";
import { Brand } from "./brand";
import { Button } from "./ui/button";
import ThemeToggle from "./ThemeToggle";

// Top bar on signed-in pages: logo, who you are, sign out.
export default function AppHeader({ user, onSignOut }) {
  return (
    <header className="tw-rise flex items-center justify-between gap-4">
      <Brand href="/app" />
      {user && (
        <div className="flex items-center gap-3">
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
          <Button variant="outline" size="sm" onClick={onSignOut}>
            <LogOut aria-hidden="true" />
            Sign out
          </Button>
        </div>
      )}
    </header>
  );
}
