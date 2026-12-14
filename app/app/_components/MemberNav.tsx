"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Crosshair, Home, LineChart, ScrollText, UserRound, Wallet } from "lucide-react";
import { Motion, Pill, SPRING } from "@/app/components/motion";

const TABS = [
  { href: "/app", label: "Today", icon: Home },
  { href: "/app/levels", label: "Levels", icon: LineChart },
  { href: "/app/setups", label: "Setups", icon: Crosshair },
  { href: "/app/tracker", label: "Tracker", icon: Wallet },
  { href: "/app/scorecard", label: "Record", icon: ScrollText },
  { href: "/app/account", label: "Account", icon: UserRound },
];

const isActive = (path: string, href: string) =>
  href === "/app" ? path === "/app" : path.startsWith(href) || (href === "/app/account" && path.startsWith("/app/feedback"));

/** Desktop: tabs in the header. */
export function TopTabs() {
  const path = usePathname() ?? "";
  return (
    <Motion>
      <nav className="hidden items-center gap-1 md:flex">
        {TABS.map((t) => {
          const on = isActive(path, t.href);
          return (
            <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
              className={`press relative isolate rounded-full px-3.5 py-1.5 text-[14px] ${on ? "text-white" : "text-white/55 hover:text-white"}`}>
              {on && <Pill id="member-top-tab" className="bg-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" />}
              {t.label}
            </Link>
          );
        })}
      </nav>
    </Motion>
  );
}

/** Phone: a bottom tab bar, thumb-reachable, with the safe-area inset. */
export function BottomTabs() {
  const path = usePathname() ?? "";
  return (
    <Motion>
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-black/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-6">
        {TABS.map((t) => {
          const on = isActive(path, t.href);
          return (
            <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
              className={`press relative flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium ${on ? "text-white" : "text-white/45"}`}>
              {on && <motion.span layoutId="member-bottom-tab" transition={SPRING} aria-hidden className="absolute inset-x-3 top-0 h-[2px] rounded-full bg-accent-gradient" />}
              <motion.span animate={{ y: on ? -1 : 0, scale: on ? 1.08 : 1 }} transition={SPRING} className="inline-flex">
                <t.icon className={`h-5 w-5 ${on ? "text-accent-green" : ""}`} strokeWidth={on ? 2.2 : 1.8} />
              </motion.span>
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
    </Motion>
  );
}
