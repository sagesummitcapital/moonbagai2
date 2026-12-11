import { Check } from "lucide-react";

// The Pro offer with the two checkout buttons. Used on Account and at the end of onboarding.
export function ProOffer({ seats, billing, footer }: { seats: number; billing: boolean; footer?: React.ReactNode }) {
  const founding = seats > 0;
  return (
    <section id="pro" className="relative scroll-mt-28 overflow-hidden rounded-3xl border border-white/20 bg-white/[0.04] p-6">
      <div aria-hidden className="absolute inset-x-6 top-0 h-px bg-accent-gradient" />
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[20px] font-semibold tracking-tight">Pro</h2>
        {founding && <span className="text-[12px] text-white/50">{seats} of 100 founding seats left</span>}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="fig text-[40px] font-bold">{founding ? "$49" : "$99"}</span>
        <span className="text-white/45">a month</span>
      </div>
      <p className="text-[13px] text-white/55">{founding ? "Founding price, locked for life." : "Your first 3 months at $49."} Or $399 a year.</p>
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
              {founding ? "Monthly · $49" : "Monthly"}
            </button>
          </form>
          <form action="/api/stripe/checkout" method="post">
            <input type="hidden" name="interval" value="year" />
            <button className="w-full rounded-full border border-white/15 px-5 py-3 font-medium hover:bg-white/[0.05]">Yearly · $399</button>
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
