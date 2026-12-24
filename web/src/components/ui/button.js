"use client";

import { cva } from "class-variance-authority";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

// shadcn/ui Button, in Tracewise colours.
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-accent/60 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-accent text-accent-ink font-semibold hover:brightness-110",
        secondary: "bg-pill text-pill-ink hover:opacity-90",
        outline: "border border-line bg-card hover:border-muted hover:bg-card-2",
        ghost: "hover:bg-card-2",
        destructive: "border border-bad/70 text-bad-text hover:bg-bad/10",
        link: "rounded-none px-0 text-accent underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-5",
        sm: "h-9 px-4 text-[13px]",
        lg: "h-12 px-6 text-[15px]",
        icon: "size-11",
        "icon-sm": "size-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

// If onClick returns a promise (an API call), the button shows a spinner and
// can't be clicked again until it finishes, so a slow server never looks like a missed tap.
function Button({ className, variant, size, asChild = false, type = "button", onClick, disabled, children, ...props }) {
  const [pending, setPending] = useState(false);
  const Comp = asChild ? Slot.Root : "button";

  function handleClick(e) {
    const result = onClick?.(e);
    if (result && typeof result.then === "function") {
      setPending(true);
      Promise.resolve(result).finally(() => setPending(false));
    }
  }

  return (
    <Comp
      data-slot="button"
      data-pending={pending || undefined}
      aria-busy={pending || undefined}
      className={cn(buttonVariants({ variant, size, className }), pending && "cursor-progress [&>svg:not(.tw-btn-spin)]:hidden")}
      {...(asChild ? { disabled } : { type, disabled: disabled || pending })}
      onClick={onClick ? handleClick : undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {pending && <LoaderCircle className="tw-btn-spin animate-spin" aria-hidden="true" />}
          {children}
        </>
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
