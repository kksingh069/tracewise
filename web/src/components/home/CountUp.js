"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// A number that runs to its new value instead of jumping.
// from: where it starts the first time. whenSeen: wait until it's on screen.
export default function CountUp({ value, from = value, decimals = 0, before = "", after = "", ms = 600, delay = 0, whenSeen = false, ...rest }) {
  const ref = useRef(null);
  const shown = useRef(from);
  const write = (n) => before + n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + after;

  useBeforePaint(() => {
    const el = ref.current;
    const start = shown.current;
    if (start === value || calm()) {
      shown.current = value;
      return;
    }
    let frame, timer, seen;
    const run = () => {
      const t0 = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - t0) / ms);
        shown.current = t === 1 ? value : start + (value - start) * (1 - (1 - t) ** 3);
        el.textContent = write(shown.current);
        if (t < 1) frame = requestAnimationFrame(step);
      };
      timer = setTimeout(() => (frame = requestAnimationFrame(step)), delay * 1000);
    };
    el.textContent = write(start);
    if (whenSeen) {
      seen = new IntersectionObserver(([e]) => e.isIntersecting && (seen.disconnect(), run()), { threshold: 0.6 });
      seen.observe(el);
    } else run();
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      seen?.disconnect();
    };
    // Only a new value starts a new run.
  }, [value]);

  return (
    <span ref={ref} {...rest}>
      {write(value)}
    </span>
  );
}
