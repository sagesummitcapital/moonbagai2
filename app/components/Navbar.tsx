"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Logo } from "./Logo";

const LINKS = [
  { href: "/#replay", label: "Replay" },
  { href: "/#lab", label: "Lab" },
  { href: "/#tour", label: "Product" },
  { href: "/track-record", label: "Track record" },
  { href: "/#pricing", label: "Pricing" },
];

/**
 * freeOpen: false once the 100 free spots are taken (lib/billing/offer.ts), so the button stops saying "free".
 * Pages that already have the offer pass it; static pages leave it out and the navbar asks /api/offer.
 */
export function Navbar({ freeOpen: given }: { freeOpen?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [fetched, setFetched] = useState<boolean | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const pathname = usePathname();
  const freeOpen = given ?? fetched ?? true;

  useEffect(() => {
    if (given !== undefined) return;
    fetch("/api/offer").then((r) => r.json()).then((o: { freeOpen?: boolean }) => setFetched(o.freeOpen !== false)).catch(() => {});
  }, [given]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => setOpen(false), [pathname]);
  // Clerk's readable "signed in since" cookie (0 when signed out). It only picks the button; /app checks for real.
  // Read in the browser so the public pages stay cached.
  useEffect(() => setSignedIn(/(?:^|;\s*)__client_uat(?:_[^=;]+)?=[1-9]\d*/.test(document.cookie)), [pathname]);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        scrolled || open ? "border-b border-white/[0.07] bg-black/80 backdrop-blur-xl" : "border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" aria-label="moonbag.ai home" className="transition-opacity hover:opacity-85">
          <Logo size="sm" />
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="text-[14px] text-white/60 transition-colors hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          {!signedIn && (
            <Link href="/sign-in" className="hidden rounded-full px-3.5 py-2 text-[14px] text-white/70 hover:text-white md:inline-flex">
              Log in
            </Link>
          )}
          <Link href={signedIn ? "/app" : "/sign-up"} className="press hidden rounded-full bg-white px-4 py-2 text-[14px] font-semibold text-black hover:bg-white/90 md:inline-flex">
            {signedIn ? "Open app" : freeOpen ? "Start free" : "Sign up"}
          </Link>
          <button
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white/80 hover:bg-white/[0.06] md:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="mb-stagger border-t border-white/[0.06] px-5 pb-6 pt-2 md:hidden">
          <nav className="flex flex-col">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="border-b border-white/[0.06] py-4 text-[17px] text-white/85">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className={`mt-6 grid gap-3 ${signedIn ? "" : "grid-cols-2"}`}>
            {!signedIn && <Link href="/sign-in" className="rounded-full border border-white/15 py-3 text-center text-[15px] font-medium">Log in</Link>}
            <Link href={signedIn ? "/app" : "/sign-up"} className="rounded-full bg-white py-3 text-center text-[15px] font-semibold text-black">{signedIn ? "Open app" : freeOpen ? "Start free" : "Sign up"}</Link>
          </div>
        </div>
      )}
    </header>
  );
}
