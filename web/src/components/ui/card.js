import { cn } from "@/lib/utils";

// shadcn/ui Card family.
function Card({ className, ...props }) {
  return <div data-slot="card" className={cn("tw-card tw-edge tw-sheen flex flex-col gap-5 rounded-3xl border border-line bg-card p-6", className)} {...props} />;
}

function CardHeader({ className, ...props }) {
  return <div data-slot="card-header" className={cn("flex flex-wrap items-start justify-between gap-3", className)} {...props} />;
}

function CardTitle({ className, ...props }) {
  return <h2 data-slot="card-title" className={cn("text-lg font-medium leading-none", className)} {...props} />;
}

function CardDescription({ className, ...props }) {
  return <p data-slot="card-description" className={cn("mt-2 text-sm text-muted", className)} {...props} />;
}

function CardContent({ className, ...props }) {
  return <div data-slot="card-content" className={cn("flex flex-col gap-4", className)} {...props} />;
}

export { Card, CardHeader, CardTitle, CardDescription, CardContent };
