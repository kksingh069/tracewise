"use client";

import { useEffect, useRef, useState } from "react";
import CountUp from "./CountUp";

// The example dashboard on the home page. Move along the chart (mouse, finger or
// arrow keys) and every number follows that day. Made-up data, labelled as an example.
const DAYS = [
  { name: "Mon", calls: 112, slow: 3.1, errors: 0.9 },
  { name: "Tue", calls: 128, slow: 3.4, errors: 0.8 },
  { name: "Wed", calls: 146, slow: 3.2, errors: 1.4 },
  { name: "Thu", calls: 171, slow: 3.9, errors: 1.2 },
  { name: "Fri", calls: 236, slow: 4.6, errors: 1.7 },
  { name: "Sat", calls: 203, slow: 4.1, errors: 1.5 },
  { name: "Sun", calls: 288, slow: 3.3, errors: 0.7 },
];
const WEEK = { calls: 1284, slow: 3.8, errors: 1.2, change: 18.2 };
const MOST = 288;
const W = 700;
const H = 220;
const LAST = DAYS.length - 1;

const POINTS = DAYS.map((d, i) => [35 + i * 105, 190 - ((d.calls - 90) / (MOST - 90)) * 150]);

// A smooth line through all the points, running on to both edges.
const LINE = (() => {
  const all = [[-30, POINTS[0][1] + 8], ...POINTS, [W + 30, POINTS[LAST][1] - 10]];
  return all.slice(1).reduce((path, [x, y], i) => {
    const [px, py] = all[i];
    const mid = (px + x) / 2;
    return `${path} C${mid} ${py} ${mid} ${y} ${x} ${y}`;
  }, `M${all[0][0]} ${all[0][1]}`);
})();

export default function LiveDashboard() {
  const [day, setDay] = useState(null); // null = the whole week
  const touched = useRef(false);

  // Show once that the chart is alive: walk through the week, then rest.
  // It stops the moment someone uses the chart.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers = [...DAYS.keys(), null].map((d, i) => setTimeout(() => !touched.current && setDay(d), 3200 + i * 850));
    return () => timers.forEach(clearTimeout);
  }, []);

  const pick = (d) => {
    touched.current = true;
    setDay(d);
  };
  const follow = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    pick(Math.max(0, Math.min(LAST, Math.round((x - 35) / 105))));
  };
  const onKey = (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (move) {
      e.preventDefault();
      pick(Math.max(0, Math.min(LAST, (day ?? (move > 0 ? -1 : LAST + 1)) + move)));
    }
    if (e.key === "Escape") pick(null);
  };

  const now = day === null ? WEEK : DAYS[day];
  const change = day ? ((DAYS[day].calls - DAYS[day - 1].calls) / DAYS[day - 1].calls) * 100 : WEEK.change;
  const [x, y] = POINTS[day ?? LAST];
  const lit = day === null ? 28 : Math.round((now.calls / MOST) * 30);

  return (
    <div className="grid gap-3.5 md:grid-cols-[4fr_8fr]">
      <div className="flex flex-col gap-3.5">
        <div className="tw-edge flex flex-col gap-3.5 rounded-2xl border border-line bg-card-2 p-5">
          <span className="flex justify-between text-sm text-muted">
            AI calls · {day === null ? "7 days" : now.name}
            <span className="flex items-center gap-1.5 text-ok-text">
              <span className="tw-live size-[7px] rounded-full bg-ok" /> Live
            </span>
          </span>
          <CountUp value={now.calls} from={0} ms={day === null ? 1100 : 450} className="font-mono text-5xl font-medium tracking-[-0.024em] tabular-nums" />
          <span aria-hidden="true" className="flex gap-[3px]">
            {Array.from({ length: 30 }, (_, i) => (
              <span key={i} className="tw-fade-in h-[18px] flex-1 rounded-sm" style={{ animationDelay: `${1.1 + i * 0.02}s` }}>
                <span className="block size-full rounded-sm transition-colors duration-300" style={{ background: i < lit ? "var(--yellow)" : "var(--line)", transitionDelay: `${i * 8}ms` }} />
              </span>
            ))}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          <div className="tw-edge flex flex-col gap-2 rounded-2xl border border-line bg-card-2 p-4">
            <span className="text-[13px] text-muted">Slow calls</span>
            <CountUp value={now.slow} from={0} decimals={1} after="s" ms={450} className="font-mono text-[26px] tabular-nums" />
          </div>
          <div className="tw-edge flex flex-col gap-2 rounded-2xl border border-line bg-card-2 p-4">
            <span className="text-[13px] text-muted">Errors</span>
            <CountUp value={now.errors} from={0} decimals={1} after="%" ms={450} className={`font-mono text-[26px] tabular-nums transition-colors duration-300 ${now.errors > 1.5 ? "text-bad-text" : "text-ok-text"}`} />
          </div>
        </div>
      </div>

      <div className="tw-edge tw-on-accent flex flex-col gap-2.5 rounded-2xl bg-accent p-5 text-accent-ink">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Calls over time</span>
          <span className="rounded-full bg-accent-ink px-2.5 py-1 font-mono text-xs text-accent tabular-nums">
            {change < 0 ? "↘" : "↗"} {Math.abs(change).toFixed(1)}%
          </span>
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Example chart of AI calls over a week. Use the arrow keys to pick a day."
          aria-valuemin={1}
          aria-valuemax={7}
          aria-valuenow={(day ?? LAST) + 1}
          aria-valuetext={day === null ? `Whole week, ${WEEK.calls} calls` : `${now.name}, ${now.calls} calls`}
          className="relative h-[200px] cursor-crosshair touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
          onPointerMove={follow}
          onPointerDown={follow}
          onPointerLeave={(e) => e.pointerType === "mouse" && pick(null)}
          onKeyDown={onKey}
        >
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0">
            <defs>
              <pattern id="lp" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="1.2" height="7" fill="#170800" opacity=".22" />
              </pattern>
            </defs>
            <path className="tw-chart-fill" d={`${LINE} L${W + 30} ${H} L-30 ${H} Z`} fill="url(#lp)" />
            <path className="tw-draw" pathLength="1" style={{ animationDelay: "1.1s" }} d={LINE} fill="none" stroke="#170800" strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
          </svg>
          {/* The marker, drawn in HTML so it never gets stretched with the chart. */}
          <span className="tw-marker pointer-events-none absolute inset-0" aria-hidden="true">
            <span className="tw-glide absolute inset-y-0 w-5 -translate-x-1/2 rounded-md bg-white/25" style={{ left: `${(x / W) * 100}%` }} />
            <span className="tw-glide absolute size-4 -translate-1/2 rounded-full border-[3px] border-accent-ink bg-white" style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }} />
            <span
              className={`tw-glide absolute rounded-lg bg-accent-ink px-2.5 py-1.5 font-mono text-xs whitespace-nowrap text-white tabular-nums ${day === null ? "opacity-0" : "opacity-100"}`}
              style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, transform: `translate(${-8 - ((day ?? LAST) / LAST) * 84}%, ${y < 70 ? "18px" : "calc(-100% - 16px)"})` }}
            >
              {(day === null ? DAYS[LAST] : now).calls} calls
            </span>
          </span>
        </div>
        <div className="relative h-4 font-mono text-[11px]" aria-hidden="true">
          {DAYS.map((d, i) => (
            <span key={d.name} className={`absolute -translate-x-1/2 transition-opacity duration-300 ${i === day ? "font-semibold" : "opacity-55"}`} style={{ left: `${(POINTS[i][0] / W) * 100}%` }}>
              {d.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
