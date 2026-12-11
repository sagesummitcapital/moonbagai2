import Link from "next/link";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { pubScorecard } from "@/lib/member/pub";
import { ScorecardView } from "../app/_components/ScorecardView";

// Public track record (spec §5): the same pub_scorecard() data members see. Every graded setup, losses included.
export const revalidate = 300;
export const metadata = {
  title: "Track record — Moonbag.ai",
  description: "Every Moonbag setup graded from entry to stop or target, wins and losses, plus every strategy in the lab.",
};

export default async function TrackRecordPage() {
  const sc = await pubScorecard(90).catch(() => null);
  return (
    <main className="relative overflow-x-hidden">
      <Navbar />
      <div className="mx-auto max-w-3xl px-5 pb-24 pt-32">
        <div className="font-mono text-[12px] uppercase tracking-[0.22em] text-accent-green">Track record</div>
        <h1 className="mt-3 text-[38px] font-bold tracking-[-0.035em] md:text-[52px]">Every setup, graded.</h1>
        <p className="mt-3 text-[16px] text-white/60">The last 90 days. Wins and losses. Nothing deleted.</p>
        <div className="mt-10">{sc ? <ScorecardView sc={sc} /> : <p className="text-white/50">The scorecard is updating. Check back in a minute.</p>}</div>
        <div className="mt-12 rounded-2xl border border-accent-green/25 bg-accent-green/[0.05] p-6 text-center">
          <p className="text-[16px]">Get live BTC levels and setups, free for 30 days.</p>
          <Link href="/sign-up" className="mt-4 inline-block rounded-full bg-accent-gradient px-6 py-3 font-semibold text-black">Get BTC free</Link>
        </div>
        <p className="mt-8 text-[12px] text-white/35">Educational information, not financial advice. Past results do not promise future ones.</p>
      </div>
      <Footer />
    </main>
  );
}
