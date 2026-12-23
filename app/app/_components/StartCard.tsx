import Link from "next/link";
import { partnerLinks, goHref, type PartnerKey, type PartnerLink } from "@/lib/member/links";
import { finishOnboarding, saveVenue } from "../actions";
import { Card } from "./ui";

/**
 * First-visit setup, on Today under the live BTC card (CR-175). It replaces the four-step /welcome wall and its
 * pricing page: a new member sees live BTC first, answers one question, gets one tip, and can hide it at any point.
 */
export async function StartCard({ venue }: { venue: string | null }) {
  const links = await partnerLinks();
  const step = venue ? 2 : 1;
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12.5px] text-white/50">Quick start · {step} of 2</span>
        <form action={finishOnboarding}><button className="text-[13px] text-white/50 hover:text-white">Hide</button></form>
      </div>
      {step === 1 ? (
        <>
          <h2 className="mt-2 text-[18px] font-semibold tracking-tight">Where do you trade?</h2>
          <form action={saveVenue} className="mt-3 grid gap-2 sm:grid-cols-3">
            {([["prop", "A prop firm"], ["exchange", "A crypto exchange"], ["ready", "I'm already set up"]] as const).map(([v, t]) => (
              <button key={v} name="venue" value={v}
                className="press rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-3 text-left text-[14.5px] font-medium hover:border-white/30">{t}</button>
            ))}
          </form>
        </>
      ) : (
        <>
          <h2 className="mt-2 text-[18px] font-semibold tracking-tight">Put the levels on your chart</h2>
          <p className="mt-1 text-[14px] leading-relaxed text-white/60">
            Open <Link href="/app/levels" className="text-white underline decoration-white/30 underline-offset-2">Levels</Link>, draw a line at each price you care about, then check <Link href="/app/setups" className="text-white underline decoration-white/30 underline-offset-2">Setups</Link> when price gets there.
          </p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[13.5px]">
            <Partner link={links.tradingview} k="tradingview" />
            {venue === "prop" && <Partner link={links.breakout} k="breakout" />}
            {venue === "exchange" && <Partner link={links.blofin} k="blofin" />}
          </div>
          <form action={finishOnboarding} className="mt-4">
            <button className="press rounded-full bg-white px-5 py-2 text-[14px] font-semibold text-black hover:bg-white/90">Done</button>
          </form>
        </>
      )}
    </Card>
  );
}

/** Opens in a new tab through /go (logged), labelled when it is an affiliate link. */
function Partner({ link, k }: { link?: PartnerLink; k: PartnerKey }) {
  if (!link) return null;
  return (
    <a href={goHref(k, "today_start")} target="_blank" rel={link.is_affiliate ? "noopener sponsored" : "noopener"}
      className="text-white/75 underline decoration-white/25 underline-offset-2 hover:text-white">
      Open {link.label.split(" (")[0]} ↗{link.is_affiliate && <span className="ml-1 text-white/40">(affiliate link)</span>}
    </a>
  );
}
