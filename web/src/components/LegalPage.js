// Shared layout for /privacy and /terms: plain, readable, one column.
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "./brand";
import ThemeToggle from "./ThemeToggle";

export function LegalPage({ label, title, updated, children }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8 sm:py-10">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-5">
          <Brand />
          <span className="rounded-full bg-card-2 px-3 py-1 font-mono text-xs text-muted">{label}</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/" className="hidden items-center gap-1.5 text-sm text-muted hover:text-text sm:inline-flex">
            <ArrowLeft className="size-4" aria-hidden="true" /> Home
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <article className="mt-12 flex flex-col gap-4 text-[15px] leading-relaxed text-text/90">
        <h1 className="text-[2.5rem] font-semibold">{title}</h1>
        <p className="text-sm text-muted">Last updated {updated}</p>
        {children}
      </article>
      <footer className="mt-16 flex flex-wrap gap-4 border-t border-line pt-6 text-sm text-muted">
        <Link href="/docs" className="hover:text-text">Docs</Link>
        <Link href="/privacy" className="hover:text-text">Privacy</Link>
        <Link href="/terms" className="hover:text-text">Terms</Link>
        <a href="https://github.com/kksingh069/tracewise" className="hover:text-text">GitHub</a>
      </footer>
    </div>
  );
}

export function H({ children }) {
  return <h2 className="mt-6 text-xl font-semibold">{children}</h2>;
}

export function List({ items }) {
  return (
    <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}
