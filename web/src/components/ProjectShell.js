"use client";

// The frame around every project page: header, breadcrumb, and the Traces / Settings tabs.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Activity, ChevronRight, LayoutDashboard, Settings } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useSession } from "./useSession";
import AppHeader from "./AppHeader";
import { Skeleton } from "./ui/skeleton";

const ProjectContext = createContext(null);
export const useProject = () => useContext(ProjectContext);

export default function ProjectShell({ children }) {
  const { id } = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useSession();
  const [project, setProject] = useState(null);

  const reload = useCallback(
    () =>
      api(`/v1/projects/${id}`)
        .then((b) => setProject(b.project))
        .catch((e) => e.status === 404 && router.replace("/app")),
    [id, router],
  );

  useEffect(() => {
    if (user) reload();
  }, [user, reload]);

  const base = `/app/projects/${id}`;
  const tabs = [
    { href: base, label: "Traces", Icon: Activity, active: pathname === base || pathname.startsWith(`${base}/traces`) },
    { href: `${base}/settings`, label: "Settings", Icon: Settings, active: pathname.startsWith(`${base}/settings`) },
  ];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8">
      <AppHeader user={user} onSignOut={signOut} />

      <nav aria-label="Breadcrumb" className="tw-rise flex items-center gap-1.5 text-sm text-muted" style={{ animationDelay: "0.04s" }}>
        <Link href="/app" className="hover:text-text">Projects</Link>
        <ChevronRight className="size-4" aria-hidden="true" />
        {project ? <span className="text-text">{project.name}</span> : <Skeleton className="h-4 w-24" />}
      </nav>

      <div className="tw-rise flex flex-wrap items-center gap-2" style={{ animationDelay: "0.08s" }}>
        {tabs.map(({ href, label, Icon, active }) => (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition",
              active ? "border-transparent bg-pill text-pill-ink" : "border-line bg-card text-muted hover:text-text",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </Link>
        ))}
        <span className="inline-flex h-10 items-center gap-2 rounded-full border border-dashed border-line px-4 text-sm text-muted" title="Coming in Phase 4">
          <LayoutDashboard className="size-4" aria-hidden="true" />
          Overview · soon
        </span>
      </div>

      <ProjectContext.Provider value={{ project, reload, user }}>{children}</ProjectContext.Provider>
    </main>
  );
}
