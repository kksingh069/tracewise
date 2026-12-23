"use client";

// Light / dark switch. The choice is saved in this browser (localStorage) and
// applied before the page paints by a tiny script in app/layout.js, so there's no flash.
import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

const EVENT = "tw-theme";
const subscribe = (cb) => (window.addEventListener(EVENT, cb), () => window.removeEventListener(EVENT, cb));
const isLight = () => document.documentElement.classList.contains("light");

export default function ThemeToggle({ className }) {
  const light = useSyncExternalStore(subscribe, isLight, () => false);

  function toggle() {
    const next = !isLight();
    document.documentElement.classList.toggle("light", next);
    try {
      localStorage.setItem("tw-theme", next ? "light" : "dark");
    } catch {
      // private mode etc. — the switch still works for this visit
    }
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={light ? "Switch to dark theme" : "Switch to light theme"}
      className={cn("flex size-11 flex-none items-center justify-center rounded-full border border-line bg-card-2 transition hover:border-muted active:scale-95", className)}
    >
      {light ? <Moon className="size-[18px]" aria-hidden="true" /> : <Sun className="size-[18px]" aria-hidden="true" />}
    </button>
  );
}
