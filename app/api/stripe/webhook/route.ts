// Stripe webhook: the ONLY writer of members.plan / status / subscription fields.
// Events: checkout.session.completed, customer.subscription.updated, customer.subscription.deleted,
// invoice.payment_failed. Signature verified; each event id processed once (stripe_events).
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PRO_STATUSES, monthlyUsd, stripe, verifyStripeSignature, type StripeSubscription } from "@/lib/billing/stripe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type StripeEvent = { id: string; type: string; data: { object: Record<string, unknown> } };

const iso = (sec?: number | null) => (sec ? new Date(sec * 1000).toISOString() : null);

/** Write a subscription's state onto its member. Finds the member by Clerk id in metadata, else by customer. */
async function applySubscription(sub: StripeSubscription, clerkId?: string | null, eventId?: string) {
  const db = supabaseAdmin();
  const item = sub.items?.data?.[0];
  const pro = PRO_STATUSES.has(sub.status);
  const mrr = pro ? monthlyUsd(sub) : 0;
  const patch = {
    plan: pro ? "pro" : "free",
    status: sub.status,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    price_id: item?.price?.id ?? null,
    // Founding is kept for life once earned; a later non-founding subscription does not clear it while paying.
    ...(sub.metadata?.founding === "true" ? { founding: true } : {}),
    current_period_end: iso(item?.current_period_end ?? sub.current_period_end),
    cancel_at_period_end: Boolean(sub.cancel_at_period_end),
    ...(mrr != null ? { mrr_usd: mrr } : {}),
    updated_at: new Date().toISOString(),
  };
  const id = clerkId || sub.metadata?.clerk_user_id;
  const cols = "clerk_user_id, plan, stripe_subscription_id, price_id, mrr_usd";
  const cur = id
    ? await db.from("members").select(cols).eq("clerk_user_id", id).maybeSingle()
    : await db.from("members").select(cols).eq("stripe_customer_id", sub.customer).maybeSingle();
  if (cur.error) throw new Error(`members read: ${cur.error.message}`);
  if (!cur.data) throw new Error(`no member for subscription ${sub.id}`);
  // An old subscription ending must not downgrade a member who is paying on a newer one.
  if (!pro && cur.data.plan === "pro" && cur.data.stripe_subscription_id && cur.data.stripe_subscription_id !== sub.id) return;
  const r = await db.from("members").update(patch).eq("clerk_user_id", cur.data.clerk_user_id);
  if (r.error) throw new Error(`members update: ${r.error.message}`);

  // Growth metrics (#1621): log plan changes for new MRR, churned MRR and churn count. Best effort, never fails the webhook.
  const wasPro = cur.data.plan === "pro";
  const before = wasPro ? Number(cur.data.mrr_usd ?? 0) : 0;
  const after = pro ? Number(mrr ?? before) : 0;
  const kind = !wasPro && pro ? "new" : wasPro && !pro ? "churn" : pro && (cur.data.price_id !== patch.price_id || before !== after) ? "change" : null;
  if (kind) {
    const ev = await db.from("member_billing_events").insert({
      member_id: cur.data.clerk_user_id, subscription_id: sub.id, kind, price_id: patch.price_id, status: sub.status,
      mrr_before: before, mrr_after: after, stripe_event_id: eventId ?? null,
    });
    if (ev.error) console.error("[stripe webhook] billing event", ev.error.message);
  }
}

export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"), secret)) {
    return NextResponse.json({ ok: false, error: "bad signature" }, { status: 400 });
  }
  const event = JSON.parse(raw) as StripeEvent;
  const db = supabaseAdmin();

  const seen = await db.from("stripe_events").select("id").eq("id", event.id).maybeSingle();
  if (seen.data) return NextResponse.json({ ok: true, duplicate: true });

  try {
    const o = event.data.object;
    switch (event.type) {
      case "checkout.session.completed": {
        if (o.mode === "subscription" && typeof o.subscription === "string") {
          const sub = await stripe<StripeSubscription>("GET", `/subscriptions/${o.subscription}`);
          await applySubscription(sub, (o.client_reference_id as string) ?? null, event.id);
        }
        break;
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        // Re-read so an out-of-order event never writes stale state.
        const sub = await stripe<StripeSubscription>("GET", `/subscriptions/${o.id as string}`);
        await applySubscription(sub, null, event.id);
        break;
      }
      case "invoice.payment_failed": {
        // Stripe retries the card (Smart Retries). Access stays while past_due; deleted/unpaid ends it.
        const subId = (o.subscription as string | undefined)
          ?? ((o.parent as { subscription_details?: { subscription?: string } } | undefined)?.subscription_details?.subscription);
        if (subId) {
          const sub = await stripe<StripeSubscription>("GET", `/subscriptions/${subId}`);
          await applySubscription(sub, null, event.id);
        }
        break;
      }
      default:
        break;
    }
  } catch (e) {
    // 500 makes Stripe retry later; the event is not marked processed.
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }

  await db.from("stripe_events").upsert({ id: event.id, type: event.type }, { onConflict: "id", ignoreDuplicates: true });
  return NextResponse.json({ ok: true });
}
