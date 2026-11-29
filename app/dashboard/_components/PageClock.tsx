"use client";

import { useEffect, useState } from "react";

/**
 * The page-wide data clock in the header (Stavros: "make sure i always know the time of this data, if i use bad data its a bad trade").
 * Shows the time the server built this view (Phoenix) and a live "how long ago" that keeps counting while the tab sits open.
 * Display only: it reads the two values the layout already has and never fetches anything.
 */
const age = (ms: number) => {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ${m % 60}m ago` : `${Math.floor(h / 24)}d ${h % 24}h ago`;
};

export default function PageClock({ at, label }: { at: string; label: string }) {
  // Age is worked out in the browser after mount, so the server and the phone never disagree on first paint.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 20000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [at]);
  const built = Date.parse(at);
  const old = now != null && Number.isFinite(built) ? age(Math.max(0, now - built)) : null;
  return (
    <span
      className="flex flex-col items-end justify-center font-mono leading-none"
      title="When this page was built (Phoenix time). Refresh pulls live prices and rebuilds it."
    >
      <span className="text-[11px] tabular-nums text-white/55">
        as of{old && <span aria-live="off"> · {old}</span>}
      </span>
      <time dateTime={at} className="fig mt-1 whitespace-nowrap text-[14px] font-medium text-white/90">
        {label}
        <span className="ml-1 text-[11px] font-normal tracking-normal text-white/45">PHX</span>
      </time>
    </span>
  );
}
