"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker } from "react-day-picker";
import { cn } from "@/lib/utils";

const arrow = "flex size-9 items-center justify-center rounded-full border border-line transition hover:border-muted hover:bg-card-2 aria-disabled:pointer-events-none aria-disabled:opacity-40";

// shadcn/ui Calendar (react-day-picker), in Tracewise colours.
function Calendar({ className, ...props }) {
  return (
    <DayPicker
      showOutsideDays
      className={cn("relative w-[15.75rem]", className)}
      classNames={{
        nav: "absolute inset-x-0 top-0 flex h-9 items-center justify-between",
        button_previous: arrow,
        button_next: arrow,
        month_caption: "flex h-9 items-center justify-center text-sm font-medium",
        month_grid: "mt-1.5 w-full border-collapse",
        weekday: "h-8 w-9 text-center text-xs font-normal text-muted",
        day: "group p-0 text-center",
        day_button:
          "size-9 rounded-full text-sm tabular-nums outline-none transition hover:bg-card-2 focus-visible:ring-2 focus-visible:ring-accent/60 disabled:pointer-events-none disabled:opacity-30 group-data-[outside]:text-muted/60 group-data-[today]:font-semibold group-data-[today]:text-accent group-data-[selected]:bg-accent group-data-[selected]:font-semibold group-data-[selected]:text-accent-ink!",
      }}
      components={{
        Chevron: ({ orientation }) => (orientation === "left" ? <ChevronLeft className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />),
      }}
      {...props}
    />
  );
}

export { Calendar };
