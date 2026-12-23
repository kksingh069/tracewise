import ApiStatus from "@/components/ApiStatus";

// Phase 0 home: proves the web app, API and database are wired together.
// The real landing page from the design replaces this in Phase 7.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-6 py-16">
      <header className="tw-rise flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-accent text-accent-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 13h4l3-8 4 14 3-6h4" />
          </svg>
        </span>
        <span className="text-lg font-semibold tracking-tight">Tracewise</span>
      </header>

      <section className="tw-rise flex flex-col gap-4" style={{ animationDelay: "0.05s" }}>
        <span className="font-mono text-xs uppercase tracking-[0.08em] text-muted">Phase 0 · setup</span>
        <h1 className="text-5xl font-semibold leading-[0.95] tracking-[-0.04em] sm:text-6xl">
          Every AI call,
          <br />
          in{" "}
          <span className="inline-block -rotate-2 rounded-full bg-accent px-5 pb-2 text-accent-ink">plain</span> sight.
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-muted">
          The pieces are connected. Next we add GitHub sign-in, projects and API keys.
        </p>
      </section>

      <section className="tw-card rounded-3xl border border-line bg-card p-6">
        <h2 className="mb-4 text-base font-medium">System status</h2>
        <ApiStatus />
      </section>
    </main>
  );
}
