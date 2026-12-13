import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { Eyebrow, PrimaryButton, ctaLabel, offerLine } from "../components/ui";
import { pubScorecard } from "@/lib/member/pub";
import { maskScorecard } from "@/lib/member/mask";
import { getOfferSafe } from "@/lib/billing/offer";
import { ScorecardView } from "../app/_components/ScorecardView";

// Public track record (spec §5): the same pub_scorecard() data members see. Every graded setup, losses included.
export const revalidate = 300;
export const metadata = {
  title: "Track record — moonbag.ai",
  description: "Every Moonbag setup graded from entry to stop or target, wins and losses, plus every strategy in the lab.",
};

export default async function TrackRecordPage() {
  const [sc, offer] = await Promise.all([pubScorecard(90).then(maskScorecard).catch(() => null), getOfferSafe()]);
  return (
    <main className="relative overflow-x-hidden">
      <Navbar freeOpen={offer?.freeOpen ?? true} />
      <div className="mx-auto max-w-3xl px-5 pb-24 pt-32 md:pt-40">
        <Eyebrow>Track record</Eyebrow>
        <h1 className="mt-3 text-[38px] font-bold tracking-[-0.035em] md:text-[52px]">Every setup, graded.</h1>
        <p className="mt-3 text-[17px] text-white/60">The last 90 days. Wins and losses. Nothing deleted.</p>
        <div className="mt-10">{sc ? <ScorecardView sc={sc} /> : <p className="text-white/50">The scorecard is updating. Check back in a minute.</p>}</div>
        <div className="mt-14 rounded-3xl border border-white/10 bg-white/[0.03] p-8 text-center">
          <p className="text-[20px] font-semibold tracking-tight">Get the levels before the trade, not after.</p>
          <p className="mt-2 text-[15px] text-white/55">{offerLine(offer)}</p>
          <PrimaryButton href="/sign-up" className="mt-6">{ctaLabel(offer)}</PrimaryButton>
        </div>
      </div>
      <Footer />
    </main>
  );
}
