// Open the Stripe Customer Portal (cancel, change card, switch monthly/yearly, invoices).
import { NextResponse } from "next/server";
import { getMember } from "@/lib/member/member";
import { stripe, stripeConfigured } from "@/lib/billing/stripe";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const origin = new URL(req.url).origin;
  const member = await getMember();
  if (!member) return NextResponse.redirect(new URL("/sign-in?redirect_url=/app/account", origin), 303);
  if (!stripeConfigured() || !member.stripe_customer_id) return NextResponse.redirect(new URL("/app/account", origin), 303);

  const s = await stripe<{ url: string }>("POST", "/billing_portal/sessions", {
    customer: member.stripe_customer_id,
    return_url: `${origin}/app/account`,
  });
  return NextResponse.redirect(s.url, 303);
}
