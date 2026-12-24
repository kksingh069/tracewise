"use client";

// The docs page's "On this page" menu. Highlights the section you're reading.
// On phones it's a sliding strip pinned to the top, and keeps the current item in view.
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const OFFSET = 120; // a heading counts as "current" once it's this close to the top

export default function DocsNav({ sections }) {
  const [active, setActive] = useState(sections[0]?.[0]);
  const strip = useRef(null);
  const clicked = useRef(0);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      // Right after a click, keep the clicked item lit while the page scrolls to it.
      if (Date.now() - clicked.current < 700) return;
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let current = sections[0][0];
      for (const [id] of sections) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top - OFFSET <= 0) current = id;
      }
      setActive(atBottom ? sections.at(-1)[0] : current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // Opened with #section in the address: start there.
    const fromHash = decodeURIComponent(window.location.hash.slice(1));
    if (sections.some(([id]) => id === fromHash)) {
      clicked.current = Date.now();
      frame = requestAnimationFrame(() => {
        frame = 0;
        setActive(fromHash);
      });
    } else {
      frame = requestAnimationFrame(update);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [sections]);

  // Phones: slide the strip so the current item is visible.
  useEffect(() => {
    const list = strip.current;
    const item = list?.querySelector(`[data-id="${active}"]`);
    if (!list || !item || list.scrollWidth <= list.clientWidth) return;
    const left = item.offsetLeft - list.clientWidth / 2 + item.clientWidth / 2;
    list.scrollTo({ left, behavior: "smooth" });
  }, [active]);

  return (
    <nav
      aria-label="On this page"
      className="sticky top-0 z-20 -mx-5 border-b border-line bg-bg/85 px-5 py-2 backdrop-blur sm:-mx-10 sm:px-10 lg:top-8 lg:mx-0 lg:self-start lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
    >
      <p className="mb-3 hidden px-3 font-mono text-[11px] tracking-[0.12em] text-muted uppercase lg:block">On this page</p>
      <ul ref={strip} className="tw-no-scrollbar relative flex gap-2 overflow-x-auto lg:flex-col lg:gap-0.5 lg:border-l lg:border-line">
        {sections.map(([id, label]) => {
          const on = id === active;
          return (
            <li key={id} data-id={id} className="relative flex-none">
              <a
                href={`#${id}`}
                aria-current={on ? "location" : undefined}
                onClick={() => {
                  clicked.current = Date.now();
                  setActive(id);
                }}
                className={cn(
                  "block rounded-full px-3 py-1.5 text-sm whitespace-nowrap transition-colors duration-200 lg:-ml-px lg:rounded-none lg:rounded-r-xl lg:border-l-2 lg:py-2 lg:pl-4",
                  on
                    ? "bg-accent/15 font-medium text-accent lg:border-accent lg:bg-accent/10"
                    : "text-muted hover:bg-card-2 hover:text-text lg:border-transparent",
                )}
              >
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
