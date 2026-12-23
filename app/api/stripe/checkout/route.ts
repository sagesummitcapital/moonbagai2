// Start a Stripe Checkout for Pro. POST from a form or fetch: interval=month|year.
// Plan never changes here; the webhook upgrades the member once Stripe confirms payment.
import { NextResponse } from "next/server";
import { getMember } from "@/lib/member/member";
import { getOffer } from "@/lib/billing/offer";
import { pickPrice, stripe, stripeConfigured } from "@/lib/billing/stripe";
import { checkoutCopy } from "@/lib/billing/plan";
import { ASK_LIMITS } from "@/lib/agent/config";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const origin = new URL(req.url).origin;
  const member = await getMember();
  if (!member) return NextResponse.redirect(new URL("/sign-in?redirect_url=/app/account", origin), 303);
  if (!stripeConfigured()) return NextResponse.json({ ok: false, error: "Billing is not switched on yet." }, { status: 503 });
  if (member.plan === "pro") return NextResponse.redirect(new URL("/app/account", origin), 303);

  let interval: "month" | "year" = "month";
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const b = (await req.json().catch(() => ({}))) as { interval?: string };
    if (b.interval === "year") interval = "year";
  } else {
    const f = await req.formData().catch(() => null);
    if (f?.get("interval") === "year") interval = "year";
  }

  // Fresh Stripe count, so the 100th $49 seat is decided on live numbers.
  const offer = await getOffer(true);
  const { price, founding } = pickPrice(interval, offer.founding);
  if (!price) return NextResponse.json({ ok: false, error: `No Stripe price set for ${interval}ly billing.` }, { status: 503 });

  // One Stripe customer per member, created once and remembered.
  let customer = member.stripe_customer_id;
  if (!customer) {
    const c = await stripe<{ id: string }>("POST", "/customers", {
      email: member.email ?? undefined, "metadata[clerk_user_id]": member.clerk_user_id,
    }, `customer-${member.clerk_user_id}`);
    customer = c.id;
    await supabaseAdmin().from("members").update({ stripe_customer_id: customer, updated_at: new Date().toISOString() })
      .eq("clerk_user_id", member.clerk_user_id);
  }

  // What they're buying, the price lock and how to cancel, beside the Subscribe button (CR-175). The merchant and
  // product names are Stripe dashboard settings and stay as they are.
  const copy = checkoutCopy({ interval, founding, prices: offer.prices, askPro: ASK_LIMITS.pro[1] });
  const session = await stripe<{ url: string }>("POST", "/checkout/sessions", {
    mode: "subscription",
    customer,
    client_reference_id: member.clerk_user_id,
    "line_items[0][price]": price,
    "line_items[0][quantity]": 1,
    "metadata[clerk_user_id]": member.clerk_user_id,
    "subscription_data[metadata][clerk_user_id]": member.clerk_user_id,
    "subscription_data[metadata][founding]": founding ? "true" : "false",
    "subscription_data[description]": copy.description,
    "custom_text[submit][message]": copy.submit,
    success_url: `${origin}/app/account?checkout=success`,
    cancel_url: `${origin}/app/account?checkout=cancelled`,
  });
  return NextResponse.redirect(session.url, 303);
}
