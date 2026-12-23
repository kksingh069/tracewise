"use client";

import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";
import { buttonVariants } from "./button";

// shadcn/ui AlertDialog: a proper "are you sure?" box instead of window.confirm().
const AlertDialog = AlertDialogPrimitive.Root;
const AlertDialogTrigger = AlertDialogPrimitive.Trigger;

function AlertDialogContent({ className, children, ...props }) {
  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Overlay className="tw-fade-in fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
      <AlertDialogPrimitive.Content
        className={cn(
          "tw-pop-in fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-3xl border border-line bg-card p-6 shadow-2xl",
          className,
        )}
        {...props}
      >
        {children}
      </AlertDialogPrimitive.Content>
    </AlertDialogPrimitive.Portal>
  );
}
const AlertDialogTitle = ({ className, ...p }) => <AlertDialogPrimitive.Title className={cn("text-lg font-semibold", className)} {...p} />;
const AlertDialogDescription = ({ className, ...p }) => (
  <AlertDialogPrimitive.Description className={cn("text-sm leading-relaxed text-muted", className)} {...p} />
);
const AlertDialogFooter = ({ className, ...p }) => <div className={cn("mt-2 flex justify-end gap-2", className)} {...p} />;
const AlertDialogCancel = ({ className, ...p }) => (
  <AlertDialogPrimitive.Cancel className={cn(buttonVariants({ variant: "outline" }), className)} {...p} />
);
const AlertDialogAction = ({ className, ...p }) => (
  <AlertDialogPrimitive.Action className={cn(buttonVariants({ variant: "destructive" }), "bg-bad/10", className)} {...p} />
);

export {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
};
