import Link from "next/link";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/member/member";
import { getOffer } from "@/lib/billing/offer";
import { stripeConfigured } from "@/lib/billing/stripe";
import { partnerLinks, goHref, type PartnerKey, type PartnerLink } from "@/lib/member/links";
import { ProOffer } from "@/app/app/_components/ProOffer";
import { finishOnboarding, saveAccount, saveAlerts, saveVenue } from "./actions";

export const dynamic = "force-dynamic";

// Onboarding (spec §8): four short steps, each skippable, then the Pro offer with "Continue free".
// Goal: a new sign-up gets through it in under a minute on a phone.
const STEPS = ["1", "2", "3", "4"] as const;

export default async function WelcomePage({ searchParams }: { searchParams: { step?: string } }) {
  const m = await getMember();
  if (!m) redirect("/sign-in?redirect_url=/welcome");
  const step = searchParams.step === "done" ? "done" : STEPS.includes(searchParams.step as never) ? searchParams.step! : "1";
  const links = await partnerLinks();
  const pro = m.tier === "pro";

  return (
    <div className="space-y-6">
      {step !== "done" && (
        <div className="flex items-center justify-between">
          <div className="flex gap-1.5" aria-label={`Step ${step} of 4`}>
            {STEPS.map((s) => (
              <span key={s} className={`h-1 w-8 rounded-full ${s <= step ? "bg-white" : "bg-white/15"}`} />
            ))}
          </div>
          <form action={finishOnboarding}>
            <button className="text-[13px] text-white/45 hover:text-white">Skip setup</button>
          </form>
        </div>
      )}

      {step === "1" && (
        <Step title="Where do you trade?" sub="So we can point you to the right place. You can change this later.">
          <form action={saveVenue} className="space-y-3">
            <Choice name="venue" value="prop" title="A prop firm" text="Trade the firm's capital after an evaluation." />
            <Partner link={links.breakout} k="breakout" placement="welcome_venue" />
            <Choice name="venue" value="exchange" title="A crypto exchange" text="Trade your own account." />
            <Partner link={links.blofin} k="blofin" placement="welcome_venue" />
            <Choice name="venue" value="ready" title="I'm already set up" text="Skip ahead." />
          </form>
          <Next href="/welcome?step=2" />
        </Step>
      )}

      {step === "2" && (
        <Step title="Your charts" sub="Moonbag gives you the levels. You can draw them on any chart.">
          <ol className="list-decimal space-y-2 pl-5 text-[15px] text-white/75">
            <li>Open <b>Levels</b> in Moonbag. Every market lists its levels with exact prices.</li>
            <li>On your chart, add a horizontal line at each price you care about.</li>
            <li>Watch for price to reach a level, then check <b>Setups</b> for the plan.</li>
          </ol>
          <Partner link={links.tradingview} k="tradingview" placement="welcome_charts" label="Open TradingView" />
          <Link href="/welcome?step=3" className="block w-full rounded-full bg-accent-gradient px-5 py-3 text-center font-semibold text-black">Next</Link>
        </Step>
      )}

      {step === "3" && (
        <Step title="Your account" sub="Used to size every setup for you. Stays private.">
          <form action={saveAccount} className="space-y-4">
            <label className="block text-[14px] text-white/65">Account size ($)
              <input name="account_size" inputMode="decimal" defaultValue={m.account_size ?? ""} placeholder="10000"
                className="mt-1 w-full rounded-xl border border-white/15 bg-black px-4 py-3 font-mono text-[16px] text-white" />
            </label>
            <label className="block text-[14px] text-white/65">Risk per trade (%)
              <input name="risk_pct" inputMode="decimal" defaultValue={m.risk_pct ?? 1}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black px-4 py-3 font-mono text-[16px] text-white" />
              <span className="mt-1 block text-[12px] text-white/40">1% is a common starting point.</span>
            </label>
            <button className="w-full rounded-full bg-accent-gradient px-5 py-3 font-semibold text-black">Save and continue</button>
          </form>
          <Next href="/welcome?step=4" />
        </Step>
      )}

      {step === "4" && (
        <Step title="Alerts" sub={pro ? "Get an email when a setup goes live, is invalidated or resolves." : "Live setup emails are part of Pro. Free members get a weekly recap of graded setups."}>
          <form action={saveAlerts} className="space-y-4">
            <label className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-4">
              <span className="text-[15px]">Email me when a setup goes live{pro ? "" : " (Pro)"}</span>
              <input type="checkbox" name="alert_email" defaultChecked={m.alert_email} className="h-5 w-5 accent-[#3EF3A2]" />
            </label>
            <button className="w-full rounded-full bg-accent-gradient px-5 py-3 font-semibold text-black">Save and continue</button>
          </form>
          <Next href="/welcome?step=done" />
        </Step>
      )}

      {step === "done" && (
        <div className="space-y-5">
          <Step title="You're set" sub={pro ? "Everything is unlocked." : m.tier === "expired" ? (m.free_trial ? "Your 30 free days are over. Pro unlocks every market." : "The 100 free spots are taken. Pro unlocks live levels and setups on every market.") : `Live BTC levels and setups are yours free for ${m.freeDaysLeft} more days.`}>
            <span />
          </Step>
          {!pro && <ProOffer offer={await getOffer()} billing={stripeConfigured()} />}
          <form action={finishOnboarding}>
            <button className={pro
              ? "w-full rounded-full bg-accent-gradient px-5 py-3 font-semibold text-black"
              : "w-full rounded-full border border-white/15 px-5 py-3 font-medium text-white/85 hover:bg-white/5"}>
              {pro ? "Open Moonbag" : m.tier === "free" ? "Continue free" : "Continue"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function Step({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-[28px] font-bold tracking-[-0.03em]">{title}</h1>
        <p className="mt-1 text-[15px] text-white/60">{sub}</p>
      </div>
      {children}
    </section>
  );
}

function Choice({ name, value, title, text }: { name: string; value: string; title: string; text: string }) {
  return (
    <button name={name} value={value}
      className="block w-full rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4 text-left transition hover:border-white/30 hover:bg-white/[0.05]">
      <span className="block text-[16px] font-medium">{title}</span>
      <span className="block text-[13px] text-white/55">{text}</span>
    </button>
  );
}

/** A partner link: opens in a new tab through /go (logged), labelled when it is an affiliate link. */
function Partner({ link, k, placement, label }: { link?: PartnerLink; k: PartnerKey; placement: string; label?: string }) {
  if (!link) return null;
  return (
    <a href={goHref(k, placement)} target="_blank" rel={link.is_affiliate ? "noopener sponsored" : "noopener"}
      className="-mt-1 block pl-4 text-[13px] text-white/70 underline decoration-white/25 underline-offset-2 hover:text-white">
      {label ?? `Open ${link.label.split(" (")[0]}`} ↗{link.is_affiliate && <span className="ml-1 text-white/40">(affiliate link)</span>}
    </a>
  );
}

function Next({ href }: { href: string }) {
  return <Link href={href} className="block text-center text-[14px] text-white/45 hover:text-white">Skip this step</Link>;
}
