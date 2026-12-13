"use client";

// Compact bottom sign-up button on phones, shown once the hero button has scrolled away (website review §7).
// Hidden while a text field has focus (keyboard open) and whenever it would cover chart controls, pricing or the
// final call (any element marked data-hide-sticky, plus #pricing).
import { useEffect, useState } from "react";
import Link from "next/link";

export function StickyCta({ heroId = "hero-cta", freeOpen = true }: { heroId?: string; freeOpen?: boolean }) {
  const [heroGone, setHeroGone] = useState(false);
  const [blocked, setBlocked] = useState(0);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const hero = document.getElementById(heroId);
    const io1 = new IntersectionObserver(([e]) => setHeroGone(!e.isIntersecting && e.boundingClientRect.top < 0));
    if (hero) io1.observe(hero);
    const seen = new Set<Element>();
    const io2 = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
      setBlocked(seen.size);
    });
    document.querySelectorAll("[data-hide-sticky], #pricing").forEach((el) => io2.observe(el));
    const onIn = (e: FocusEvent) => setTyping((e.target as HTMLElement)?.matches?.("input, textarea, select") ?? false);
    const onOut = () => setTyping(false);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => { io1.disconnect(); io2.disconnect(); document.removeEventListener("focusin", onIn); document.removeEventListener("focusout", onOut); };
  }, [heroId]);

  const show = heroGone && blocked === 0 && !typing;
  return (
    <div aria-hidden={!show}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-black/85 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl transition-transform duration-200 md:hidden ${show ? "translate-y-0" : "pointer-events-none translate-y-full"}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1 text-[12px] leading-tight text-white/60">{freeOpen ? "BTC levels, setups and AI questions. No card." : "Every market, live setups and alerts."}</div>
        <Link href="/sign-up" tabIndex={show ? 0 : -1} className="shrink-0 rounded-full bg-accent-gradient px-5 py-2.5 text-[14px] font-semibold text-black">{freeOpen ? "Start free" : "Get Pro"}</Link>
      </div>
    </div>
  );
}
