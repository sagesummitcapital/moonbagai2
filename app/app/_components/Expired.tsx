import Link from "next/link";
import { AFTER_TRIAL, endDate } from "@/lib/billing/plan";

/**
 * Shown on every member page once the 30 free days are over (Stavros, 2026-12-11), or straight away for members
 * who signed up after the 100 free spots were taken (trial = false, pricing change 2026-12-13).
 */
export function Expired({ trial = true, endedAt }: { trial?: boolean; endedAt?: string }) {
  return (
    <section className="surface rounded-3xl px-6 py-10 text-center">
      <h1 className="text-[26px] font-bold tracking-[-0.03em]">{trial ? "Your 30 free days are over" : "Live levels and setups are on Pro"}</h1>
      <p className="mx-auto mt-2 max-w-sm text-[15px] text-white/55">
        {trial
          ? `${endedAt ? `They ended ${endDate(endedAt)}. ` : ""}Live BTC levels, live setups, the market read and Ask Moonbag are locked. ${AFTER_TRIAL.stays} Nothing was charged.`
          : "The 100 free spots are taken. Go Pro for live levels and setups on every market. The track record is open to everyone."}
      </p>
      <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
        <Link href="/app/account#pro" className="rounded-full bg-accent-gradient px-6 py-3 font-semibold text-black hover:brightness-110">Go Pro</Link>
        {trial && <Link href="/app/tracker" className="rounded-full border border-white/15 px-6 py-3 font-medium hover:bg-white/[0.04]">Your tracker</Link>}
        <Link href="/app/scorecard" className="rounded-full border border-white/15 px-6 py-3 font-medium hover:bg-white/[0.04]">See the track record</Link>
      </div>
    </section>
  );
}
