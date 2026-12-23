// Small shared pieces, so every screen looks the same.
import Link from "next/link";

export function Logo({ size = 36 }) {
  return (
    <span
      className="flex items-center justify-center rounded-full bg-accent text-accent-ink"
      style={{ width: size, height: size }}
    >
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 13h4l3-8 4 14 3-6h4" />
      </svg>
    </span>
  );
}

export function Brand({ href = "/" }) {
  return (
    <Link href={href} className="flex items-center gap-3">
      <Logo />
      <span className="text-lg font-semibold tracking-tight">Tracewise</span>
    </Link>
  );
}

const BUTTONS = {
  primary: "bg-accent text-accent-ink font-semibold hover:brightness-105",
  dark: "bg-pill text-pill-ink font-medium",
  ghost: "border border-line bg-card hover:border-muted",
  danger: "border border-bad text-bad-text hover:bg-bad/10",
};

export function Button({ variant = "ghost", className = "", ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 ${BUTTONS[variant]} ${className}`}
      {...props}
    />
  );
}

export function Card({ className = "", ...props }) {
  return <div className={`tw-card rounded-3xl border border-line bg-card p-6 ${className}`} {...props} />;
}

export function TextInput({ label, className = "", ...props }) {
  return (
    <label className={`flex flex-col gap-2 ${className}`}>
      <span className="text-sm font-medium">{label}</span>
      <input
        className="min-h-11 rounded-full border border-line bg-card-2 px-4 text-sm outline-none transition focus:border-accent"
        {...props}
      />
    </label>
  );
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-2xl bg-bad/15 px-4 py-3 text-sm text-bad-text">
      {children}
    </p>
  );
}

export function GitHubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.6-1.4-2.2-.2-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.7 1a9.4 9.4 0 0 1 5 0c1.9-1.3 2.7-1 2.7-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.4 4.8-4.6 5 .4.3.7.9.7 1.9V21c0 .3.2.6.7.5A10 10 0 0 0 12 2z" />
    </svg>
  );
}
