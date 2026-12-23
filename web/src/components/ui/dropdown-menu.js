"use client";

import { DropdownMenu as Menu } from "radix-ui";
import { cn } from "@/lib/utils";

// shadcn/ui DropdownMenu: used for the project switcher.
const DropdownMenu = Menu.Root;
const DropdownMenuTrigger = Menu.Trigger;

function DropdownMenuContent({ className, sideOffset = 8, ...props }) {
  return (
    <Menu.Portal>
      <Menu.Content
        sideOffset={sideOffset}
        className={cn("tw-fade-in z-50 min-w-56 rounded-2xl border border-line bg-card p-1.5 shadow-2xl", className)}
        {...props}
      />
    </Menu.Portal>
  );
}

function DropdownMenuItem({ className, ...props }) {
  return (
    <Menu.Item
      className={cn(
        "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-sm outline-none select-none data-[highlighted]:bg-card-2 [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}

const DropdownMenuLabel = ({ className, ...p }) => <Menu.Label className={cn("px-3 pt-2 pb-1 text-xs text-muted", className)} {...p} />;
const DropdownMenuSeparator = ({ className, ...p }) => <Menu.Separator className={cn("my-1.5 h-px bg-line", className)} {...p} />;

export { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger };
