"use client";

// The thin orange bar at the very top of the screen. It appears when you click a
// link to another page, or while any API call is running, so a click never looks
// ignored. Waits 120 ms first, so quick things don't flash it.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { isBusy, startBusy, subscribeBusy } from "@/lib/busy";

export default function TopProgress() {
  const busy = useSyncExternalStore(subscribeBusy, isBusy, () => false);
  const pathname = usePathname();
  const stopNav = useRef(null);
  const [shown, setShown] = useState(false);

  // A click on a link to another page on this site starts a "page change".
  useEffect(() => {
    function onClick(e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.("a[href]");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      stopNav.current?.();
      const stop = startBusy();
      stopNav.current = stop;
      setTimeout(stop, 10000); // never stuck
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // The new page arrived: the page change is done.
  useEffect(() => {
    stopNav.current?.();
    stopNav.current = null;
  }, [pathname]);

  useEffect(() => {
    const t = setTimeout(() => setShown(busy), busy ? 120 : 0);
    return () => clearTimeout(t);
  }, [busy]);

  return (
    <div aria-hidden="true" className={`tw-progress ${shown ? "is-on" : ""}`}>
      <span />
    </div>
  );
}
