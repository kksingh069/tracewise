import { cn } from "@/lib/utils";

// shadcn/ui Skeleton: a shimmering placeholder while data loads.
function Skeleton({ className, ...props }) {
  return <div data-slot="skeleton" className={cn("tw-shimmer rounded-2xl bg-card-2", className)} {...props} />;
}

export { Skeleton };
