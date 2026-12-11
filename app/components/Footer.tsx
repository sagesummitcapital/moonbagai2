import Link from "next/link";
import { Logo } from "./Logo";
import { DISCLAIMER } from "./ui";

const COLS: [string, [string, string][]][] = [
  ["Product", [["How it works", "/#how-it-works"], ["Features", "/#features"], ["Track record", "/track-record"], ["Pricing", "/#pricing"], ["FAQ", "/#faq"]]],
  ["Company", [["Contact", "/contact"], ["Privacy", "/privacy"], ["Terms", "/terms"]]],
  ["Follow", [["X", "https://x.com/moonbagai"], ["Email", "mailto:hello@moonbag.ai"]]],
];

export function Footer() {
  return (
    <footer className="border-t border-white/[0.07] bg-black">
      <div className="mx-auto max-w-6xl px-5 py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-[14px] leading-relaxed text-white/50">
              The trading system that keeps testing itself. Live levels, setups and a public scorecard.
            </p>
          </div>
          {COLS.map(([title, links]) => (
            <div key={title}>
              <div className="text-[12px] font-medium uppercase tracking-[0.18em] text-white/35">{title}</div>
              <ul className="mt-4 space-y-2.5 text-[14px]">
                {links.map(([label, href]) => (
                  <li key={href}>
                    {href.startsWith("/") ? (
                      <Link href={href} className="text-white/60 hover:text-white">{label}</Link>
                    ) : (
                      <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="text-white/60 hover:text-white">{label}</a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-white/[0.06] pt-6 text-[12px] leading-relaxed text-white/35 md:flex-row md:justify-between">
          <p className="max-w-2xl">{DISCLAIMER}</p>
          <p className="shrink-0">© {new Date().getFullYear()} moonbag.ai</p>
        </div>
      </div>
    </footer>
  );
}
