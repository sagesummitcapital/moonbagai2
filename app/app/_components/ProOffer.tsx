// The Pro offer with the two checkout buttons. Used on Account and at the end of onboarding.
export function ProOffer({ seats, billing, footer }: { seats: number; billing: boolean; footer?: React.ReactNode }) {
  return (
    <section id="pro" className="scroll-mt-28 rounded-2xl border border-accent-green/25 bg-accent-green/[0.04] p-5">
      <h2 className="text-lg font-semibold">Go Pro</h2>
      <p className="mt-1 text-[14px] text-white/60">
        {seats > 0
          ? `Founding access: ${seats} of 100 seats left at $49 a month, locked for life.`
          : "$99 a month, with your first 3 months at $49."}
      </p>
      {billing ? (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <form action="/api/stripe/checkout" method="post">
            <input type="hidden" name="interval" value="month" />
            <button className="w-full rounded-full bg-accent-green px-5 py-2.5 font-semibold text-black sm:w-auto">
              {seats > 0 ? "Monthly, $49" : "Monthly"}
            </button>
          </form>
          <form action="/api/stripe/checkout" method="post">
            <input type="hidden" name="interval" value="year" />
            <button className="w-full rounded-full border border-white/15 px-5 py-2.5 font-medium hover:bg-white/5 sm:w-auto">Yearly, $399</button>
          </form>
        </div>
      ) : (
        <p className="mt-3 text-[13px] text-white/40">Payments open soon.</p>
      )}
      {footer}
      <p className="mt-3 text-[12px] text-white/40">Cancel any time from your Account page. Educational information, not financial advice.</p>
    </section>
  );
}
