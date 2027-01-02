"use client";

import { useState } from "react";
import InView from "./InView";

// "Alerts" on the home page: move the limit and see how many alerts you'd get.
// An example day, in % of calls that failed each hour.
const HOURS = [1, 2, 1, 4, 2, 3, 9, 14, 8, 3, 1, 2, 6, 3, 1, 2];
const TOP = 16;

// One alert each time it goes over the limit, not one per hour.
const alerts = (limit) => HOURS.filter((h, i) => h > limit && !(HOURS[i - 1] > limit)).length;

export default function LimitPicker() {
  const [limit, setLimit] = useState(5);
  const n = alerts(limit);
  return (
    <InView className="flex flex-1 flex-col gap-5">
      <span className="text-[clamp(4rem,9vw,7.5rem)] leading-[0.9] font-medium tracking-[-0.04em] tabular-nums">
        {limit}<span className="text-[0.35em] opacity-50">%</span>
      </span>
      <div className="relative flex h-20 items-end gap-1" aria-hidden="true">
        {HOURS.map((h, i) => (
          <span key={i} className="tw-grow-up h-full flex-1" style={{ "--i": i }}>
            <span className={`absolute inset-x-0 bottom-0 rounded-sm transition-colors duration-300 ${h > limit ? "bg-accent" : "bg-current opacity-20"}`} style={{ height: `${(h / TOP) * 100}%` }} />
          </span>
        ))}
        <span className="absolute inset-x-0 border-t-2 border-dashed border-current opacity-60 transition-[bottom] duration-200" style={{ bottom: `${(limit / TOP) * 100}%` }} />
      </div>
      <input type="range" min="1" max="15" value={limit} onChange={(e) => setLimit(Number(e.target.value))} aria-label="Limit for failed calls, in percent" aria-valuetext={`${limit}%, ${n} alerts`} className="tw-range w-full" />
      <span className="text-[15px] leading-relaxed">
        <strong className="font-semibold">
          {n === 0 ? "No alert" : n === 1 ? "1 alert" : `${n} alerts`} on this example day.
        </strong>{" "}
        <span className="opacity-70">You choose the limit. Go over it and you hear once on Slack, Discord or email, and once more when it&apos;s fine again.</span>
      </span>
    </InView>
  );
}
