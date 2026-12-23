import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

// shadcn/ui Badge, with Tracewise status colours.
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium [&_svg]:size-3",
  {
    variants: {
      variant: {
        default: "bg-card-2 text-muted",
        success: "bg-ok/15 text-ok-text",
        warning: "bg-accent/15 text-accent",
        destructive: "bg-bad/15 text-bad-text",
        outline: "border border-line text-muted",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function Badge({ className, variant, ...props }) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
