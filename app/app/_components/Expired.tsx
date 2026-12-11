import Link from "next/link";

/** Shown on every member page once the 30 free days are over (Stavros, 2026-12-11). */
export function Expired() {
  return (
    <section className="rounded-3xl border border-white/[0.08] bg-white/[0.025] px-6 py-10 text-center">
      <h1 className="text-[26px] font-bold tracking-[-0.03em]">Your 30 free days are over</h1>
      <p className="mx-auto mt-2 max-w-sm text-[15px] text-white/55">Go Pro to keep live levels and setups on every market. The track record stays open to you.</p>
      <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
        <Link href="/app/account#pro" className="rounded-full bg-accent-gradient px-6 py-3 font-semibold text-black hover:brightness-110">Go Pro</Link>
        <Link href="/app/scorecard" className="rounded-full border border-white/15 px-6 py-3 font-medium hover:bg-white/[0.04]">See the track record</Link>
      </div>
    </section>
  );
}
