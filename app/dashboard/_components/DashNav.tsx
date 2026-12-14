"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * CR-78 (Stavros, 2026-11-13: "simple saas product"): five pages — Today · Levels · Setups · Scorecard · System.
 * Older pages stay reachable in a group's sub-row (System holds the archive) until he retires them.
 * Earlier: layered flow (Stavros, 2026-11-01: "make the Moonbag tool itself visually have a flow ... a hedge fund platform ... layer it so it's a
 * simpler tool but still highlights all the main things"). Command → Trade → Holdings → Review → Research → System.
 * Every old route still exists — it lives in one group's sub-row, which shows only while you are in that group.
 * (Earlier: four destinations instead of fourteen tabs, 2026-10-15: "my attention is my most valuable asset".)
 */
/** `archive` only changes how a link is drawn (muted, after an "Archive" divider). Every route stays reachable. */
type Item = { href: string; label: string; short?: string; archive?: boolean };
type Group = { label: string; href: string; items: Item[] };

export const NAV: Group[] = [
  { label: "Today", href: "/dashboard", items: [] },
  { label: "Levels", href: "/dashboard/levels", items: [] },
  {
    label: "Setups",
    href: "/dashboard/setups",
    items: [
      { href: "/dashboard/setups", label: "Setups" },
      { href: "/dashboard/lab", label: "Strategy lab" },
    ],
  },
  {
    label: "Scorecard",
    href: "/dashboard/scorecard",
    items: [
      { href: "/dashboard/scorecard", label: "Scorecard" },
      { href: "/dashboard/prop", label: "Prop account" },
      { href: "/dashboard/prop/sim", label: "Prop eval simulator" },
      { href: "/dashboard/journal", label: "Journal" },
      { href: "/dashboard/tracker", label: "Trade tracker" },
      { href: "/dashboard/performance", label: "Performance" },
      { href: "/dashboard/robinhood", label: "Robinhood" },
      { href: "/dashboard/coinbase", label: "Coinbase" },
    ],
  },
  {
    label: "System",
    href: "/dashboard/system",
    items: [
      { href: "/dashboard/system", label: "System" },
      { href: "/dashboard/agents", label: "Agents" },
      { href: "/dashboard/growth", label: "Growth" },
      // The leverage desk is his daily-income page: named plainly and kept with the live pages (2026-11-28 design pass).
      { href: "/dashboard/leverage", label: "Leverage desk" },
      // Archive (CR-78): older pages, reachable from System until Stavros retires them.
      { href: "/dashboard/command", label: "Old home", archive: true },
      { href: "/dashboard/positions", label: "Positions", archive: true },
      { href: "/dashboard/opportunities", label: "Opportunities", archive: true },
      { href: "/dashboard/audit", label: "Monthly audit", archive: true },
      { href: "/dashboard/history", label: "History", archive: true },
      { href: "/dashboard/intelligence", label: "Intelligence", archive: true },
      { href: "/dashboard/gauge", label: "Retail gauge", archive: true },
      { href: "/dashboard/entropy", label: "Macro map", archive: true },
      { href: "/dashboard/mentors", label: "Research notes", archive: true },
    ],
  },
];

const inGroup = (g: Group, path: string | null) =>
  g.items.length ? g.items.some((i) => path?.startsWith(i.href)) : path === g.href;

const FOCUS = "outline-none focus-visible:ring-1 focus-visible:ring-white/50";

export function DashNav() {
  const path = usePathname();
  const active = NAV.find((g) => inGroup(g, path)) ?? NAV[0];
  const live = active.items.filter((i) => !i.archive);
  const archive = active.items.filter((i) => i.archive);

  // Phone: the sub-row scrolls sideways, so bring the page you are on into view instead of leaving it off-screen.
  const row = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const box = row.current;
    const cur = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (box && cur) box.scrollLeft = Math.max(0, cur.offsetLeft - (box.clientWidth - cur.offsetWidth) / 2);
  }, [path]);

  const sub = (i: Item) => {
    // The most specific match wins, so /dashboard/prop/sim lights up the simulator and not also "Prop account".
    const on = Boolean(path?.startsWith(i.href)) && !active.items.some((o) => o.href.length > i.href.length && o.href.startsWith(i.href) && path?.startsWith(o.href));
    return (
      <Link
        key={i.href}
        href={i.href}
        aria-current={on ? "page" : undefined}
        className={`inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-md px-1 text-[12.5px] transition ${FOCUS} ${
          on ? "font-medium text-white" : i.archive ? "text-white/40 hover:text-white" : "text-white/60 hover:text-white"
        }`}
      >
        <span className={`inline-flex h-7 items-center rounded-md px-2 ${on ? "bg-white/[0.1] ring-1 ring-inset ring-white/15" : ""}`}>{i.label}</span>
      </Link>
    );
  };

  return (
    <div className="flex flex-col">
      {/* Five pages, one row at every width. The page you are on carries a white bar that sits on the header's hairline. */}
      <nav aria-label="Desk sections" className="-mb-px grid grid-cols-5 sm:-ml-4 sm:flex sm:gap-1">
        {NAV.map((g) => {
          const on = g === active;
          return (
            <Link
              key={g.href}
              href={g.href}
              aria-current={on ? "page" : undefined}
              className={`inline-flex min-h-[40px] items-center justify-center border-b-2 px-0.5 text-center text-[12.5px] tracking-tight transition sm:px-4 sm:text-[13.5px] ${FOCUS} ${
                on ? "border-white font-semibold text-white" : "border-transparent text-white/55 hover:border-white/20 hover:text-white"
              }`}
            >
              {g.label}
            </Link>
          );
        })}
      </nav>
      {active.items.length > 1 && (
        <div className="relative -mx-4 border-t border-white/[0.08] md:-mx-8">
          <nav ref={row} aria-label={`${active.label} pages`} className="no-scrollbar flex items-center overflow-x-auto px-1 md:px-5">
            {live.map(sub)}
            {archive.length > 0 && (
              <span className="ml-2 mr-1 inline-flex h-5 shrink-0 items-center border-l border-white/15 pl-3 font-mono text-[11px] uppercase tracking-[0.16em] text-white/40">
                Archive
              </span>
            )}
            {archive.map(sub)}
            <span className="w-8 shrink-0 md:hidden" aria-hidden />
          </nav>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-black to-transparent md:hidden" aria-hidden />
        </div>
      )}
    </div>
  );
}
