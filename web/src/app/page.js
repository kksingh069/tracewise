import { Suspense } from "react";
import ApiStatus from "@/components/ApiStatus";
import SignInNotice from "@/components/SignInNotice";
import { ArrowRight } from "lucide-react";
import { Brand, GitHubIcon } from "@/components/brand";
import { Card } from "@/components/ui/card";
import { SIGN_IN_URL } from "@/lib/api";

// Home page: sign in, plus the live system status from Phase 0.
// The full landing page from the design replaces this in Phase 7.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-6 py-16">
      <header className="tw-rise">
        <Brand />
      </header>

      <section className="tw-rise flex flex-col gap-6" style={{ animationDelay: "0.05s" }}>
        <h1 className="text-5xl font-semibold leading-[0.95] tracking-[-0.04em] sm:text-6xl">
          Every AI call,
          <br />
          in <span className="inline-block -rotate-2 rounded-full bg-accent px-5 pb-2 text-accent-ink">plain</span> sight.
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-muted">
          Tracewise records each prompt, response, model, latency and cost, so you can find slow calls and catch
          silent failures.
        </p>
        <div className="flex flex-col items-start gap-3">
          {/* A plain link: the browser travels to GitHub and back. */}
          <a
            href={SIGN_IN_URL}
            className="group inline-flex min-h-12 items-center gap-3 rounded-full bg-pill px-6 text-[15px] font-medium text-pill-ink transition active:scale-[0.97]"
          >
            <GitHubIcon />
            Sign in with GitHub
            <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden="true" />
          </a>
          <Suspense fallback={null}>
            <SignInNotice />
          </Suspense>
        </div>
      </section>

      <Card className="tw-rise" style={{ animationDelay: "0.12s" }}>
        <h2 className="mb-4 text-base font-medium">System status</h2>
        <ApiStatus />
      </Card>
    </main>
  );
}
