"use client";

// The frame around every project page, as in the design:
//   left rail (logo, Overview, Traces, Users, Team, Activity, Alerts, Investigator, Prompts, Settings, theme switch)
//   top bar (project switcher, you, sign out)
// On phones the rail becomes a row of tabs under the top bar.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Bell, Check, ChevronDown, CircleUserRound, FolderKanban, History, House, FlaskConical, LoaderCircle, LogOut, Plus, Rows3, SearchCheck, Settings, Users } from "lucide-react";
import { RoleBadge } from "./TeamScreen";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useSession } from "./useSession";
import { Logo } from "./brand";
import ThemeToggle from "./ThemeToggle";
import ExampleDataNotice from "./ExampleDataNotice";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

const ProjectContext = createContext(null);
export const useProject = () => useContext(ProjectContext);

// can(project, "member") → true for members and owners. Hides buttons you aren't allowed to use
// (the API checks again, so this is only for a tidy screen).
const RANK = { viewer: 1, member: 2, owner: 3 };
export const can = (project, need) => Boolean(project) && RANK[project.role] >= RANK[need];

// One rail icon. `soon` items are planned (Phase 6) and can't be clicked yet.
function RailItem({ href, label, Icon, active, soon, dot, dotWord = "over the limit", pending, onTap }) {
  const look = cn(
    "flex size-12 items-center justify-center rounded-full transition active:scale-90",
    pending ? "tw-pending bg-pill/70 text-pill-ink" : active ? "bg-pill text-pill-ink" : "text-muted hover:bg-card-2 hover:text-text",
    soon && "cursor-not-allowed opacity-40 hover:bg-transparent hover:text-muted",
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {soon ? (
          <span role="link" aria-disabled="true" aria-label={`${label} (coming soon)`} className={look}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
        ) : (
          <Link href={href} onClick={onTap} aria-label={dot ? `${label} (${dot} ${dotWord})` : label} aria-current={active ? "page" : undefined} aria-busy={pending || undefined} className={cn(look, "relative")}>
            <Icon className="size-5" aria-hidden="true" />
            {dot > 0 && <span className="tw-live absolute top-3 right-3 size-2 rounded-full border-2 border-card bg-accent" aria-hidden="true" />}
          </Link>
        )}
      </TooltipTrigger>
      <TooltipContent side="right">{soon ? `${label} · coming soon` : dot ? `${label} · ${dot} ${dotWord}` : label}</TooltipContent>
    </Tooltip>
  );
}

function ProjectSwitcher({ project, projects }) {
  const router = useRouter();
  if (!project) return <Skeleton className="h-10 w-40 rounded-full" />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="tw-edge flex min-h-10 min-w-0 max-w-[55vw] items-center gap-2 rounded-full border border-line bg-card px-3.5 text-sm transition sm:max-w-none hover:border-muted data-[state=open]:border-muted"
        >
          <span className="tw-live size-2 flex-none rounded-full bg-ok" aria-hidden="true" />
          <span className="truncate">{project.name}</span>
          <ChevronDown className="size-3.5 text-muted" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>Switch project</DropdownMenuLabel>
        {(projects || [project]).map((p) => (
          <DropdownMenuItem key={p.id} onSelect={() => router.push(`/${p.slug}`)}>
            <FolderKanban className="text-muted" aria-hidden="true" />
            <span className="flex-1">{p.name}</span>
            {p.role !== "owner" && <span className="text-xs text-muted">{p.role}</span>}
            {String(p.id) === String(project.id) && <Check className="text-accent" aria-hidden="true" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/app")}>
          <Plus className="text-muted" aria-hidden="true" /> All projects / new project
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function ProjectShell({ children }) {
  const { project: slug } = useParams(); // "career-os" from /career-os/traces
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useSession();
  const [project, setProject] = useState(null);
  const [projects, setProjects] = useState(null);
  const tabsRef = useRef(null);
  // The tab you just tapped, until its page shows up: it lights up straight away.
  const [tapped, setTapped] = useState(null); // { href, from: pathname }
  const pendingHref = tapped && tapped.from === pathname ? tapped.href : null;
  const tap = (href) => (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || href === pathname) return;
    setTapped({ href, from: pathname });
  };

  // Phones: slide the tab row so the page you're on is visible.
  useEffect(() => {
    // Only the row scrolls sideways; scrollIntoView would also move the page.
    const row = tabsRef.current;
    const tab = row?.querySelector('[aria-current="page"]');
    if (tab) row.scrollTo({ left: tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.clientWidth) / 2, behavior: "smooth" });
  }, [pathname]);

  const reload = useCallback(
    () =>
      api(`/v1/projects/${slug}`)
        .then((b) => setProject(b.project))
        .catch((e) => e.status === 404 && router.replace("/app")),
    [slug, router],
  );

  useEffect(() => {
    if (!user) return;
    reload();
    api("/v1/projects")
      .then((b) => setProjects(b.projects))
      .catch(() => {}); // the switcher just shows the current project
  }, [user, reload]);

  const base = `/${slug}`;
  const items = [
    { href: base, label: "Overview", Icon: House, active: pathname === base },
    { href: `${base}/traces`, label: "Traces", Icon: Rows3, active: pathname.startsWith(`${base}/traces`) },
    { href: `${base}/users`, label: "Users", Icon: CircleUserRound, active: pathname.startsWith(`${base}/users`) },
    { href: `${base}/team`, label: "Team", Icon: Users, active: pathname.startsWith(`${base}/team`), dot: project?.waiting_requests || 0, dotWord: "waiting" },
    { href: `${base}/activity`, label: "Activity", Icon: History, active: pathname.startsWith(`${base}/activity`) },
    { href: `${base}/alerts`, label: "Alerts", Icon: Bell, active: pathname.startsWith(`${base}/alerts`), dot: project?.firing_alerts || 0 },
    { href: `${base}/investigator`, label: "Investigator", Icon: SearchCheck, active: pathname.startsWith(`${base}/investigator`) },
    { href: `${base}/prompts`, label: "Prompts", Icon: FlaskConical, active: pathname.startsWith(`${base}/prompts`) },
    { href: `${base}/settings`, label: "Settings", Icon: Settings, active: pathname.startsWith(`${base}/settings`) },
  ];

  return (
    <TooltipProvider>
      <div className="flex w-full flex-1 gap-5 p-3 sm:p-5">
        {/* Left rail (tablets and computers) */}
        <nav
          aria-label="Project"
          className="tw-fade-in tw-edge tw-sheen sticky top-5 hidden h-[calc(100vh-40px)] w-[76px] flex-none flex-col items-center gap-2 rounded-3xl border border-line bg-card py-4 md:flex"
        >
          <Link href="/app" aria-label="All projects" className="mb-5 transition hover:scale-105">
            <Logo size={48} />
          </Link>
          {items.map((item) => (
            <RailItem key={item.label} {...item} active={item.active && !pendingHref} pending={item.href === pendingHref} onTap={tap(item.href)} />
          ))}
          <div className="flex-1" />
          <ThemeToggle />
        </nav>

        <main className="flex min-w-0 flex-1 flex-col gap-5">
          {/* Top bar */}
          <header className="tw-rise flex items-center gap-2 px-1 pt-1 sm:gap-3">
            <Link href="/app" aria-label="All projects" className="flex-none md:hidden">
              <Logo size={40} />
            </Link>
            <ProjectSwitcher project={project} projects={projects} />
            {project && project.role !== "owner" && <span className="hidden sm:inline-flex"><RoleBadge role={project.role} /></span>}
            <div className="min-w-0 flex-1" />
            <span className="flex-none md:hidden">
              <ThemeToggle />
            </span>
            {user && (
              <div className="flex flex-none items-center gap-2 sm:gap-3">
                {user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatarUrl} alt="" width="40" height="40" className="hidden size-10 rounded-full ring-2 ring-line sm:block" />
                ) : (
                  <span className="hidden size-10 items-center justify-center rounded-full bg-pill text-sm font-semibold text-pill-ink sm:flex">
                    {user.login.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <span className="hidden text-sm lg:inline">{user.name || user.login}</span>
                <Button variant="outline" size="icon" aria-label="Sign out" onClick={signOut}>
                  <LogOut aria-hidden="true" />
                </Button>
              </div>
            )}
          </header>

          {/* Tabs instead of the rail on phones */}
          <div ref={tabsRef} className="tw-rise tw-no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 md:hidden">
            {items
              .filter((i) => !i.soon)
              .map(({ href, label, Icon, active, dot }) => {
                const pending = href === pendingHref;
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={tap(href)}
                    aria-current={active ? "page" : undefined}
                    aria-busy={pending || undefined}
                    className={cn(
                      "inline-flex h-10 flex-none items-center gap-2 rounded-full border px-4 text-sm font-medium transition active:scale-95",
                      pending || (active && !pendingHref) ? "border-transparent bg-pill text-pill-ink" : "border-line bg-card text-muted",
                      pending && "tw-pending",
                    )}
                  >
                    {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Icon className="size-4" aria-hidden="true" />}
                    {label}
                    {dot > 0 && <span className="size-2 rounded-full bg-accent" aria-label={`${dot} new`} />}
                  </Link>
                );
              })}
          </div>

          <ExampleDataNotice project={project} canRemove={can(project, "member")} onRemoved={reload} />
          <ProjectContext.Provider value={{ project, reload, user }}>{children}</ProjectContext.Provider>
        </main>
      </div>
    </TooltipProvider>
  );
}
