import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getMember } from "@/lib/member/member";
import { getOffer } from "@/lib/billing/offer";
import { stripeConfigured } from "@/lib/billing/stripe";
import { saveAlertPref, saveSizing } from "../actions";
import { AFTER_TRIAL, endDate } from "@/lib/billing/plan";
import { ProLock } from "../_components/ProLock";
import { ProOffer } from "../_components/ProOffer";
import { ConnectCard } from "../_components/ConnectCard";
import { Card, H, PageTitle } from "../_components/ui";

export const dynamic = "force-dynamic";

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

const input = "mt-1.5 w-full rounded-xl border border-white/12 bg-black px-3.5 py-2.5 font-mono text-[15px] text-white focus:border-white/30 focus:outline-none";
const saveBtn = "rounded-full border border-white/15 px-5 py-2.5 text-[14px] font-medium hover:bg-white/[0.05]";

// Account: plan, Pro offer, sizing, alerts, feedback. Sign-out lives in the avatar menu.
export default async function AccountPage({ searchParams }: { searchParams: { checkout?: string } }) {
  const m = await getMember();
  if (!m) return null;
  const offer = await getOffer();
  const billing = stripeConfigured();
  const paying = m.plan === "pro";
  const pro = m.tier === "pro";

  const sizing = (
    <form action={saveSizing} className="mt-4 grid grid-cols-[1fr_7rem] gap-3 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
      <label className="text-[13px] text-white/55">Account size ($)
        <input name="account_size" inputMode="decimal" defaultValue={pro ? m.account_size ?? "" : ""} placeholder="10000" className={input} />
      </label>
      <label className="text-[13px] text-white/55">Risk per trade (%)
        <input name="risk_pct" inputMode="decimal" defaultValue={pro ? m.risk_pct ?? 1 : 1} className={input} />
      </label>
      <button className={`${saveBtn} col-span-2 sm:col-span-1`}>Save</button>
    </form>
  );
  const alerts = (
    <form action={saveAlertPref} className="flex items-center justify-between gap-4">
      <label className="flex items-start gap-3 text-[14px]">
        <input type="checkbox" name="alert_email" defaultChecked={pro && m.alert_email} className="mt-0.5 h-5 w-5 shrink-0 accent-[#3EF3A2]" />
        <span>
          Email me when a setup goes live
          <span className="block text-[12.5px] text-white/45">Coming soon: no emails are sent yet.{pro ? " Save your choice now and it applies when they start. For alerts today, use the webhook below." : ""}</span>
        </span>
      </label>
      <button className={saveBtn}>Save</button>
    </form>
  );

  return (
    <div className="space-y-4">
      <PageTitle>Account</PageTitle>

      {searchParams.checkout === "success" && (
        <div className="rounded-2xl border border-accent-green/30 bg-accent-green/[0.07] px-4 py-3 text-[14px]">
          Payment received. Pro switches on as soon as Stripe confirms it, usually within a few seconds. Refresh if it hasn&apos;t yet.
        </div>
      )}

      <Card>
        <div className="text-[13px] text-white/45">Your plan</div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-2 text-[24px] font-semibold tracking-tight">
          {m.isOwner && !paying ? "Admin access" : paying ? "Pro" : m.tier === "free" ? "Free" : m.free_trial ? "Free trial ended" : "No plan yet"}
          {m.founding && paying && <span className="text-[13px] font-medium text-accent-green">Founding member</span>}
        </div>
        <p className="mt-1 text-[14px] text-white/55">
          {paying
            ? m.cancel_at_period_end
              ? `Cancelled. Pro stays on until ${day(m.current_period_end)}.`
              : m.status === "past_due"
                ? "Your last payment failed. Stripe will retry; update your card to keep Pro."
                : `Renews ${day(m.current_period_end)}.`
            : m.isOwner
              ? "Everything is unlocked: every market, the desk and agent connections. No billing."
            : m.tier === "free"
              ? `Live BTC levels and setups are free until ${endDate(m.free_until, true)} (${m.freeDaysLeft} ${m.freeDaysLeft === 1 ? "day" : "days"} left).`
              : m.free_trial
                ? `Your 30 free days ended ${endDate(m.free_until)}. ${AFTER_TRIAL.stays}`
                : "The 100 free spots were taken before you joined. Pro unlocks live levels and setups; the track record is open to everyone."}
        </p>
        {m.tier === "free" && (
          <dl className="mt-4 grid gap-2 text-[13.5px] sm:grid-cols-2">
            <div className="rounded-2xl bg-white/[0.04] px-4 py-3"><dt className="font-medium">Stays free after that</dt><dd className="mt-1 text-white/60">{AFTER_TRIAL.stays}</dd></div>
            <div className="rounded-2xl bg-white/[0.04] px-4 py-3"><dt className="font-medium">Locks on that date</dt><dd className="mt-1 text-white/60">{AFTER_TRIAL.locks} {AFTER_TRIAL.charge}</dd></div>
          </dl>
        )}
        {paying && m.stripe_customer_id && (
          <form action="/api/stripe/portal" method="post" className="mt-4">
            <button className={saveBtn}>Manage billing</button>
          </form>
        )}
      </Card>

      {!pro && <ProOffer offer={offer} billing={billing} />}

      <Card>
        <section id="sizing" className="scroll-mt-28">
          <H>Position sizing</H>
          <p className="-mt-2 text-[13px] text-white/50">Sizes every setup to your account. Private to you.</p>
          {pro ? sizing : <ProLock id="tip-sizing" tip="Pro sizes every setup to your account and risk. Upgrade to set it.">{sizing}</ProLock>}
        </section>
      </Card>

      <Card>
        <H>Alerts</H>
        {pro ? alerts : <ProLock id="tip-alerts" tip="Setup emails will be part of Pro when they launch.">{alerts}</ProLock>}
      </Card>

      <ConnectCard />

      <Link href="/app/feedback" className="surface lift flex items-center justify-between rounded-3xl px-5 py-4 md:px-6">
        <span>
          <span className="block text-[15px] font-semibold">Send feedback</span>
          <span className="block text-[13px] text-white/50">Tell us what to build next. We email you when it&apos;s live.</span>
        </span>
        <ChevronRight className="h-5 w-5 text-white/40" />
      </Link>
    </div>
  );
}
