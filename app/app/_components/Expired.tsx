import Link from "next/link";

/** Shown on every member page once the 30 free days are over (Stavros, 2026-12-11). */
export function Expired() {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center">
      <h1 className="text-xl font-semibold">Your 30 free days are over</h1>
      <p className="mt-2 text-white/60">Go Pro to keep live levels and setups on every market.</p>
      <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
        <Link href="/app/account#pro" className="rounded-full bg-accent-green px-5 py-2.5 font-semibold text-black">Go Pro</Link>
        <Link href="/app/scorecard" className="rounded-full border border-white/15 px-5 py-2.5 font-medium">Track record</Link>
      </div>
    </section>
  );
}
