"use client";

import { useEffect, useRef } from "react";

// Plays the little animations inside it once, when it scrolls into view.
// Things inside use the classes tw-grow-x, tw-grow-up, tw-appear and tw-type (globals.css).
// Without JavaScript nothing is hidden: everything just stands there finished.
export default function InView({ children, amount = 0.4, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.dataset.motion = "wait";
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.dataset.motion = "play";
        seen.disconnect();
      },
      { threshold: amount },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, [amount]);
  return (
    <div ref={ref} {...rest}>
      {children}
    </div>
  );
}
