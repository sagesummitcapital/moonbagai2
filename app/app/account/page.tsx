import { getMember, foundingSeatsLeft } from "@/lib/member/member";
import { stripeConfigured } from "@/lib/billing/stripe";
import { saveAlertPref, saveSizing } from "../actions";
import { ProOffer } from "../_components/ProOffer";

export const dynamic = "force-dynamic";

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

// Account, phase 2 version: plan and billing. Alert settings and the referral link arrive in later phases.
export default async function AccountPage({ searchParams }: { searchParams: { checkout?: string } }) {
  const m = await getMember();
  if (!m) return null;
  const seats = await foundingSeatsLeft();
  const billing = stripeConfigured();
  const paying = m.plan === "pro";

  return (
    <div className="space-y-5">
      {searchParams.checkout === "success" && (
        <div className="rounded-xl border border-accent-green/30 bg-accent-green/[0.07] px-4 py-3 text-[14px]">
          Payment received. Pro switches on as soon as Stripe confirms it, usually within a few seconds. Refresh if it hasn&apos;t yet.
        </div>
      )}

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h1 className="text-sm font-medium uppercase tracking-[0.2em] text-white/50">Your plan</h1>
        <div className="mt-2 text-2xl font-semibold">
          {m.isOwner && !paying ? "Owner (full access)" : paying ? "Pro" : m.tier === "free" ? "Free" : "Free trial ended"}
          {m.founding && paying && <span className="ml-2 align-middle text-[13px] font-medium text-accent-green">Founding member</span>}
        </div>
        <p className="mt-1 text-[14px] text-white/60">
          {paying
            ? m.cancel_at_period_end
              ? `Cancelled. Pro stays on until ${day(m.current_period_end)}.`
              : m.status === "past_due"
                ? "Your last payment failed. Stripe will retry; update your card to keep Pro."
                : `Renews ${day(m.current_period_end)}.`
            : m.tier === "free"
              ? `Live BTC for ${m.freeDaysLeft} more ${m.freeDaysLeft === 1 ? "day" : "days"}. Pro adds every market, alerts and the position sizer.`
              : "Your 30 free days are over. The public track record stays open."}
        </p>
        {paying && m.stripe_customer_id && (
          <form action="/api/stripe/portal" method="post" className="mt-4">
            <button className="rounded-full border border-white/15 px-5 py-2.5 text-[14px] font-medium hover:bg-white/5">Manage billing</button>
          </form>
        )}
      </section>

      {!paying && <ProOffer seats={seats} billing={billing} />}

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="text-sm font-medium uppercase tracking-[0.2em] text-white/50">Your account size</h2>
        <p className="mt-1 text-[13px] text-white/55">Used by the position sizer on every setup{m.tier === "pro" ? "" : " (Pro)"}. Stays private to you.</p>
        <form action={saveSizing} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 text-[13px] text-white/60">Account size ($)
            <input name="account_size" inputMode="decimal" defaultValue={m.account_size ?? ""} placeholder="10000"
              className="mt-1 w-full rounded-lg border border-white/15 bg-black px-3 py-2 font-mono text-white" />
          </label>
          <label className="w-full text-[13px] text-white/60 sm:w-32">Risk per trade (%)
            <input name="risk_pct" inputMode="decimal" defaultValue={m.risk_pct ?? 1}
              className="mt-1 w-full rounded-lg border border-white/15 bg-black px-3 py-2 font-mono text-white" />
          </label>
          <button className="rounded-full border border-white/15 px-5 py-2 text-[14px] font-medium hover:bg-white/5">Save</button>
        </form>
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="text-sm font-medium uppercase tracking-[0.2em] text-white/50">Alerts</h2>
        <p className="mt-1 text-[13px] text-white/55">
          {m.tier === "pro" ? "An email when a setup goes live, is invalidated or resolves." : "Live setup emails are part of Pro. Free members get a weekly recap."}
        </p>
        <form action={saveAlertPref} className="mt-3 flex items-center justify-between gap-4">
          <label className="flex items-center gap-3 text-[14px]">
            <input type="checkbox" name="alert_email" defaultChecked={m.alert_email} className="h-5 w-5 accent-[#3EF3A2]" />
            Email me when a setup goes live{m.tier === "pro" ? "" : " (Pro)"}
          </label>
          <button className="rounded-full border border-white/15 px-5 py-2 text-[14px] font-medium hover:bg-white/5">Save</button>
        </form>
      </section>

    </div>
  );
}
