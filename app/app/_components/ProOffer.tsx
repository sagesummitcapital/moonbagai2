import { Check } from "lucide-react";
import type { Offer } from "@/lib/billing/offer";

const usd = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

// The Pro offer with the two checkout buttons. Used on Account and at the end of onboarding.
// Prices and seats come from getOffer(): $49 while fewer than 100 people pay (Stripe count), then $99.
export function ProOffer({ offer, billing, footer }: { offer: Offer; billing: boolean; footer?: React.ReactNode }) {
  const { founding, foundingLeft, prices, monthly } = offer;
  return (
    <section id="pro" className="relative scroll-mt-28 overflow-hidden rounded-3xl border border-white/20 bg-white/[0.04] p-6">
      <div aria-hidden className="absolute inset-x-6 top-0 h-px bg-accent-gradient" />
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[20px] font-semibold tracking-tight">Pro</h2>
        {founding && foundingLeft != null && <span className="text-[12px] text-white/50">{foundingLeft} of 100 seats left at {usd(prices.founding)}</span>}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="fig text-[40px] font-bold">{usd(monthly)}</span>
        <span className="text-white/45">a month</span>
      </div>
      <p className="text-[13px] text-white/55">
        {founding
          ? `Founding price for the first 100 members, kept while your subscription stays active. Then ${usd(prices.standard)} a month for new members.`
          : "Cancel any time."}{" "}
        Or {usd(prices.annual)} a year.
      </p>
      <ul className="mt-5 space-y-2.5 text-[14.5px] text-white/75">
        {["Every market: crypto, gold and stocks", "Email alerts when a setup goes live", "Position size on every setup"].map((i) => (
          <li key={i} className="flex gap-3"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-green" />{i}</li>
        ))}
      </ul>
      {billing ? (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <form action="/api/stripe/checkout" method="post">
            <input type="hidden" name="interval" value="month" />
            <button className="w-full rounded-full bg-accent-gradient px-5 py-3 font-semibold text-black hover:brightness-110">
              Monthly · {usd(monthly)}
            </button>
          </form>
          <form action="/api/stripe/checkout" method="post">
            <input type="hidden" name="interval" value="year" />
            <button className="w-full rounded-full border border-white/15 px-5 py-3 font-medium hover:bg-white/[0.05]">Yearly · {usd(prices.annual)}</button>
          </form>
        </div>
      ) : (
        <p className="mt-5 text-[13px] text-white/40">Payments open soon.</p>
      )}
      {footer}
      <p className="mt-4 text-[12px] text-white/35">Cancel any time from this page. Educational information, not financial advice.</p>
    </section>
  );
}
