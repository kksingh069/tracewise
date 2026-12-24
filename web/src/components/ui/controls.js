"use client";

// Small shared controls: an on/off switch, a segmented picker and a textarea.
import { cn } from "@/lib/utils";

export function Toggle({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("relative h-7 w-12 flex-none rounded-full border border-line transition disabled:opacity-50", checked ? "bg-accent" : "bg-card-2")}
    >
      <span className={cn("absolute top-0.5 size-[22px] rounded-full bg-pill shadow transition-[left]", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

export function Segmented({ options, value, onChange, label, disabled }) {
  return (
    <div role="radiogroup" aria-label={label} className="tw-edge inline-flex rounded-full border border-line bg-card-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-8 rounded-full px-3 text-xs font-medium transition disabled:opacity-50",
            value === o.value ? "bg-pill text-pill-ink" : "text-muted hover:text-text",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Textarea({ className, ...props }) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "w-full min-w-0 resize-y rounded-3xl border border-line bg-card-2 px-4 py-3 text-sm leading-relaxed outline-none transition placeholder:text-muted focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
