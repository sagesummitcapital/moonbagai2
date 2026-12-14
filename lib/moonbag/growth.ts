// Loads the growth metrics (journal #1621) for /dashboard/growth and GET /api/moonbag/metrics. Server only.
// The math lives in growthCalc.ts. Tracking of sources, daily activity and billing events started 2026-12-14;
// earlier sign-ups have no source and no activity history.
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ownerEmails } from "@/lib/auth/owner";
import { getOffer } from "@/lib/billing/offer";
import { PRICE_IDS } from "@/lib/billing/stripe";
import { computeGrowth, phxDay, type GActivity, type GBilling, type GMember } from "./growthCalc";

export const TRACKING_SINCE = "2026-12-14";

async function all<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, cap = 50_000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < cap; from += 1000) {
    const r = await build(from, from + 999);
    if (r.error) throw new Error(r.error.message);
    out.push(...(r.data ?? []));
    if ((r.data ?? []).length < 1000) break;
  }
  return out;
}

export async function getGrowthMetrics(days = 30) {
  const db = supabaseAdmin();
  const actFrom = phxDay(new Date(Date.now() - 150 * 86_400_000));
  const [members, activity, billing, offer] = await Promise.all([
    all<GMember>((a, b) => db.from("members")
      .select("clerk_user_id, email, plan, status, price_id, founding, free_trial, free_until, onboarded_at, referred_by, utm_source, utm_medium, utm_campaign, signup_referrer, mrr_usd, created_at")
      .order("created_at").range(a, b)),
    all<GActivity>((a, b) => db.from("member_activity").select("member_id, day").gte("day", actFrom).order("day").range(a, b)),
    all<GBilling>((a, b) => db.from("member_billing_events").select("member_id, kind, mrr_before, mrr_after, at").order("at").range(a, b)),
    getOffer().catch(() => null),
  ]);
  const metrics = computeGrowth({
    members, activity, billing, ownerEmails: ownerEmails(), priceIds: PRICE_IDS, days,
    offer: offer ? { freeLeft: offer.freeLeft, foundingLeft: offer.foundingLeft, paidStripe: offer.paid } : null,
  });
  return { ...metrics, tracking_since: TRACKING_SINCE };
}
