"use client";

// A date box that opens our calendar. The value is text like "2026-12-28", or "" for no date.
import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { Calendar } from "./ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

// Built from year, month and day, so the time zone can never move it to the day before.
const toDate = (text) => (/^\d{4}-\d{2}-\d{2}$/.test(text || "") ? new Date(...text.split("-").map((n, i) => Number(n) - (i === 1 ? 1 : 0))) : undefined);
const toText = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

export default function DateField({ id, value, onChange, before, after }) {
  const [open, setOpen] = useState(false);
  const date = toDate(value);
  const pick = (text) => {
    onChange(text);
    setOpen(false);
  };
  // "2026-12-28" texts compare in date order. The same day in both boxes would show nothing.
  const off = (day) => Boolean((before && toText(day) >= before) || (after && toText(day) <= after));
  const today = new Date();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          className={cn(
            "flex h-11 w-full items-center gap-2.5 rounded-full border border-line bg-card-2 px-4 text-left text-sm outline-none transition hover:border-muted focus-visible:border-accent data-[state=open]:border-accent",
            !date && "text-muted",
          )}
        >
          <CalendarDays className="size-4 flex-none text-muted" aria-hidden="true" />
          {date ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Any date"}
        </button>
      </PopoverTrigger>
      <PopoverContent>
        <Calendar mode="single" autoFocus selected={date} defaultMonth={date || toDate(before) || toDate(after)} disabled={off} onSelect={(d) => pick(d ? toText(d) : "")} />
        <div className="mt-3 flex justify-between border-t border-line pt-3 text-sm">
          <button type="button" className="rounded-full px-3 py-1.5 text-muted transition hover:bg-card-2 hover:text-text" onClick={() => pick("")}>
            Any date
          </button>
          {!off(today) && (
            <button type="button" className="rounded-full px-3 py-1.5 font-medium text-accent transition hover:bg-card-2" onClick={() => pick(toText(today))}>
              Today
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
