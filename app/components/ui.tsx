// Site-wide primitives (brand kit: black and white carry the design; the gradient is an accent only,
// used on the one primary action per screen, the ".ai" and live dots).
import Link from "next/link";
import { ArrowRight } from "lucide-react";

type BtnProps = { href: string; children: React.ReactNode; className?: string; arrow?: boolean };

const base =
  "press group inline-flex items-center justify-center gap-2 rounded-full font-semibold focus-visible:outline-offset-4";

/** The one primary action per screen. */
export function PrimaryButton({ href, children, className = "", arrow = true }: BtnProps) {
  return (
    <Link href={href} className={`${base} bg-accent-gradient px-6 py-3 text-[15px] text-black hover:brightness-110 ${className}`}>
      {children}
      {arrow && <ArrowRight className="h-4 w-4 transition-transform duration-300 [transition-timing-function:var(--ease-spring)] group-hover:translate-x-1" />}
    </Link>
  );
}

export function SecondaryButton({ href, children, className = "" }: Omit<BtnProps, "arrow">) {
  return (
    <Link href={href} className={`${base} border border-white/15 px-6 py-3 text-[15px] font-medium text-white hover:border-white/30 hover:bg-white/[0.04] ${className}`}>
      {children}
    </Link>
  );
}

export function Eyebrow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`text-[12px] font-medium uppercase tracking-[0.18em] text-white/45 ${className}`}>{children}</div>;
}

export function LiveDot({ className = "" }: { className?: string }) {
  return (
    <span className={`relative inline-flex h-1.5 w-1.5 ${className}`}>
      <span className="absolute inset-0 animate-ping rounded-full bg-accent-green opacity-40" />
      <span className="relative h-1.5 w-1.5 rounded-full bg-accent-green" />
    </span>
  );
}

export const DISCLAIMER =
  "Educational information, not financial advice. Setups are hypothetical until you take them. Past results do not promise future ones. You make every trade decision yourself.";

/** The scope of the free offer, shown right under every "Start free" button (website review 2026-12-13). */
export const OFFER_LINE = "BTC levels, setups and 5 AI questions a day. No card required.";

// Pricing change (Stavros, 2026-12-13): the free 30 days are for the first 100 sign-ups only. Once those spots are
// gone (lib/billing/offer.ts getOffer().freeOpen), every call to action switches to the paid offer on its own.
type CtaOffer = { freeOpen: boolean; monthly: number } | null | undefined;
const freeOn = (o: CtaOffer) => o?.freeOpen ?? true;

/** Main button label: "Start free for 30 days" while free spots are left, then "Get Pro". */
export const ctaLabel = (o: CtaOffer) => (freeOn(o) ? "Start free for 30 days" : "Get Pro");
/** Short header / sticky button label. */
export const ctaShort = (o: CtaOffer) => (freeOn(o) ? "Start free" : "Sign up");
/** The line under every main button. */
export const offerLine = (o: CtaOffer) =>
  freeOn(o) ? OFFER_LINE : `Live levels and setups on every market, position sizing and agent access. $${o!.monthly} a month, cancel any time.`;
