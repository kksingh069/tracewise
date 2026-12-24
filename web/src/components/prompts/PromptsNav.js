"use client";

// The header shared by the three Prompts pages: Versions · Lab · Evals.
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { FlaskConical, GitCompareArrows, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { path: "", label: "Versions", Icon: GitCompareArrows, hint: "How each prompt does in your real app" },
  { path: "/lab", label: "Lab", Icon: FlaskConical, hint: "Pick a model, shorten a prompt" },
  { path: "/evals", label: "Evals", Icon: ListChecks, hint: "Test prompts before you ship" },
];

export default function PromptsNav({ title, subtitle, children }) {
  const { project } = useParams();
  const pathname = usePathname();
  const base = `/${project}/prompts`;
  const current = TABS.slice()
    .reverse()
    .find((t) => pathname.startsWith(base + t.path));

  return (
    <div className="tw-rise flex flex-col gap-4" style={{ animationDelay: "0.05s" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.024em]">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>}
        </div>
        {children}
      </div>
      <nav aria-label="Prompts" className="tw-no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
        {TABS.map((t) => {
          const active = current === t;
          return (
            <Link
              key={t.label}
              href={base + t.path}
              aria-current={active ? "page" : undefined}
              title={t.hint}
              className={cn(
                "relative inline-flex h-10 flex-none items-center gap-2 rounded-full px-4 text-sm font-medium transition active:scale-95",
                active ? "bg-card-2 text-text" : "text-muted hover:bg-card-2/60 hover:text-text",
              )}
            >
              <t.Icon className={cn("size-4", active && "text-accent")} aria-hidden="true" />
              {t.label}
              {active && <span className="tw-grow-x absolute inset-x-4 bottom-1 h-0.5 origin-left rounded-full bg-accent" aria-hidden="true" />}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
