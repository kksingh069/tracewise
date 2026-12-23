"use client";

// The Overview's charts, drawn with plain SVG (no chart library).
import { useState } from "react";
import { cn, formatMs, formatNumber } from "@/lib/utils";

// Colours used for models and error types, in order.
export const SERIES = [
  { fill: "var(--accent)", ink: "var(--accent-ink)" },
  { fill: "var(--yellow)", ink: "#1a1400" },
  { fill: "var(--pill)", ink: "var(--pill-ink)" },
  { fill: "var(--card-2)", ink: "var(--text)" },
];

export function bucketLabel(at, step) {
  const d = new Date(at);
  return step === "hour"
    ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
}

// A smooth line through the points (Catmull-Rom curve turned into SVG "C" commands).
function smoothPath(points) {
  if (points.length === 1) return `M0 ${points[0][1]} L800 ${points[0][1]}`;
  let d = `M${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${[c1, c2, p2].map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ")}`;
  }
  return d;
}

// The big orange chart: calls per hour/day. Move the mouse over it to see one bucket.
export function CallsChart({ timeline, step }) {
  const [hover, setHover] = useState(null);
  const n = timeline.length;
  const W = 800;
  const H = 226;
  const max = Math.max(4, Math.ceil((Math.max(...timeline.map((t) => t.calls)) * 1.15) / 4) * 4);
  const x = (i) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v) => H - 2 - (v / max) * (H - 4);
  const points = timeline.map((t, i) => [x(i), y(t.calls)]);
  const line = smoothPath(points);

  const hi = hover ?? n - 1;
  const point = timeline[hi];
  const leftPct = n === 1 ? 50 : (hi / (n - 1)) * 100;

  // About 7 labels along the bottom, evenly spaced.
  const every = Math.max(1, Math.ceil(n / 7));
  const labels = timeline.map((t, i) => (i % every === 0 || i === n - 1 ? bucketLabel(t.at, step) : null));

  function onMove(e) {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  }

  return (
    <div className="flex h-[260px]">
      <div aria-hidden="true" className="flex w-10 flex-col justify-between pb-6 font-mono text-[11px] opacity-70">
        <span>{max}</span>
        <span>{max / 2}</span>
        <span>0</span>
      </div>
      <div className="relative flex-1" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H} role="img" aria-label="Line chart of AI calls over time" className="block">
          <defs>
            <pattern id="tw-hp" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="1.2" height="7" fill="#170800" opacity=".22" />
            </pattern>
          </defs>
          <line x1="0" y1="1" x2={W} y2="1" stroke="#170800" strokeOpacity=".12" vectorEffect="non-scaling-stroke" />
          <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="#170800" strokeOpacity=".12" vectorEffect="non-scaling-stroke" />
          <path key={`a${n}${max}`} className="tw-fade-in" d={`${line} L${W} ${H} L0 ${H} Z`} fill="url(#tw-hp)" />
          <path key={`l${n}${max}`} className="tw-draw" pathLength="1" d={line} fill="none" stroke="#170800" strokeWidth="2.2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div
          className="pointer-events-none absolute top-0 -ml-[11px] h-[226px] w-[22px] rounded-md bg-gradient-to-b from-white/0 to-white/40 transition-[left] duration-150"
          style={{ left: `${leftPct}%` }}
        />
        <div
          className="pointer-events-none absolute -mt-[7px] -ml-[7px] size-3.5 rounded-full border-[3px] border-[#170800] bg-white transition-[left,top] duration-150"
          style={{ left: `${leftPct}%`, top: `${y(point.calls)}px` }}
        />
        <div
          className="pointer-events-none absolute top-3 flex w-44 flex-col gap-2 rounded-2xl bg-[#0b0b0b] p-3 shadow-xl transition-[left,right] duration-200"
          style={leftPct > 62 ? { right: `${100 - leftPct + 3}%` } : { left: `${leftPct + 3}%` }}
        >
          <div className="flex justify-between gap-3 text-xs text-[#a3a3a0]">
            <span>{bucketLabel(point.at, step)}</span>
            <span className="font-mono">{point.calls ? `${formatMs(point.p95Ms)} p95` : ""}</span>
          </div>
          <div className="font-mono text-xl font-medium text-[#f3f3f1]">
            {formatNumber(point.calls)} call{point.calls === 1 ? "" : "s"}
          </div>
          <div className="flex justify-center gap-2 rounded-full bg-[#262626] px-2.5 py-1 text-xs">
            <span className="text-[#ff8a85]">{point.errors} errors</span>
            <span className="text-[#ffc15c]">{point.fallbacks} fallbacks</span>
          </div>
        </div>
        <div aria-hidden="true" className="flex justify-between pt-2 font-mono text-[11px] opacity-70">
          {labels.filter(Boolean).map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

// Tall bars: what share of calls each model answered.
export function ModelBars({ models }) {
  const total = models.reduce((s, m) => s + m.calls, 0) || 1;
  const top = models.slice(0, 4);
  return (
    <div className="grid min-h-[190px] flex-1 gap-2.5" style={{ gridTemplateColumns: `repeat(${Math.max(top.length, 1)}, minmax(0, 1fr))` }}>
      {top.map((m, i) => {
        const pct = Math.round((m.calls / total) * 100);
        const c = SERIES[i % SERIES.length];
        return (
          <div key={m.model} className="flex min-w-0 flex-col gap-2">
            <div className="tw-hatch relative flex-1 overflow-hidden rounded-2xl bg-card-2">
              <div
                className={cn("tw-grow-y absolute inset-x-0 bottom-0 rounded-2xl px-3 py-2.5", i === 3 && "border border-dashed border-muted")}
                style={{ height: `${Math.min(Math.max(pct * 1.2, 22), 100)}%`, background: c.fill, color: c.ink, animationDelay: `${0.3 + i * 0.1}s` }}
              >
                <span className="font-mono text-[13px] font-medium">{pct}%</span>
              </div>
            </div>
            <span className="truncate text-center font-mono text-xs text-muted" title={m.model}>
              {m.model}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// Ring chart: why model attempts failed (rate limit, timeout, …).
export function ErrorDonut({ slices, total, label = "failures" }) {
  const R = 70;
  const C = 2 * Math.PI * R;
  const gap = slices.length > 1 ? 14 : 0;
  const lengths = slices.map((s) => (s.value / (total || 1)) * C);
  const arcs = slices.map((s, i) => {
    const start = lengths.slice(0, i).reduce((a, b) => a + b, 0); // where this slice begins on the ring
    return {
      ...s,
      color: SERIES[i % SERIES.length].fill,
      dash: `${Math.max(lengths[i] - gap, 0.5).toFixed(1)} ${C.toFixed(1)}`,
      offset: (-start - gap / 2).toFixed(1),
    };
  });
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative size-[180px] flex-none">
        <svg className="tw-spin-in" viewBox="0 0 180 180" width="180" height="180" role="img" aria-label={`Ring chart of ${total} ${label} by reason`}>
          <circle cx="90" cy="90" r={R} fill="none" stroke="var(--card-2)" strokeWidth="22" />
          {arcs.map((a) => (
            <circle
              key={a.label}
              cx="90"
              cy="90"
              r={R}
              fill="none"
              stroke={a.color}
              strokeWidth="22"
              strokeLinecap="round"
              strokeDasharray={a.dash}
              strokeDashoffset={a.offset}
              transform="rotate(-90 90 90)"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
          <span className="font-mono text-3xl font-medium">{formatNumber(total)}</span>
          <span className="text-xs text-muted">{label}</span>
        </div>
      </div>
      <ul className="flex min-w-[150px] flex-1 flex-col gap-2.5">
        {arcs.map((a) => (
          <li key={a.label} className="flex items-center gap-2.5 text-[13px]">
            <span className="size-2.5 flex-none rounded-[3px]" style={{ background: a.color }} />
            <span className="flex-1">{a.label}</span>
            <span className="font-mono text-muted">{a.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
