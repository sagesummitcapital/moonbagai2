// getMember(): the ONLY place member plan checks happen (launch spec §5). Server only.
//
// Resolves the signed-in Clerk user to a `members` row, creating a free row on first visit.
// Tier rules (Stavros, 2026-12-11):
//   pro     - an active, trialing or past-due Stripe subscription (the webhook sets plan = 'pro'), or a desk owner
//   free    - live BTC for 30 days after sign-up (members.free_until), first 100 sign-ups only (2026-12-13)
//   expired - free window over: public scorecard and the upgrade offer only
// The webhook (app/api/stripe/webhook) is the only writer of plan, status and the subscription fields.

import { currentUser } from "@clerk/nextjs/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ownerEmails } from "@/lib/auth/owner";
import { grantsFreeTrial } from "@/lib/billing/offer";

export type MemberRow = {
  clerk_user_id: string; email: string | null; plan: "free" | "pro"; status: string;
  stripe_customer_id: string | null; stripe_subscription_id: string | null; price_id: string | null;
  founding: boolean; current_period_end: string | null; cancel_at_period_end: boolean; free_until: string;
  /** False when they signed up after the 100 free spots were gone (no free window at all). */
  free_trial: boolean;
  onboarded_at: string | null; venue_choice: string | null; account_size: number | null; risk_pct: number;
  alert_email: boolean; referral_code: string | null; referred_by: string | null; created_at: string;
};

export type MemberTier = "free" | "pro" | "expired";

export type Member = MemberRow & {
  tier: MemberTier;
  /** Days left in the free window (free tier only). */
  freeDaysLeft: number;
  isOwner: boolean;
};

export function tierOf(row: Pick<MemberRow, "plan" | "free_until">, isOwner = false, now = new Date()): MemberTier {
  if (isOwner || row.plan === "pro") return "pro";
  return now < new Date(row.free_until) ? "free" : "expired";
}

/** The signed-in member, or null when nobody is signed in. */
export async function getMember(): Promise<Member | null> {
  const user = await currentUser();
  if (!user) return null;
  // Verified addresses only (audit 2026-12-11): this email decides isOwner.
  const verified = user.emailAddresses.filter((e) => e.verification?.status === "verified");
  const primary = verified.find((e) => e.id === user.primaryEmailAddressId) ?? verified[0];
  // Admin access (Stavros, 2026-12-12): the owner can be signed in with a primary email that is not on
  // MOONBAG_OWNER_EMAILS, so any verified address on the list counts, same as getOwnerAccess(). That address
  // is the one stored on the row, so agent keys (lib/agent/keys.ts) resolve to the same tier.
  const owners = ownerEmails();
  const ownerHit = verified.find((e) => owners.includes(e.emailAddress.toLowerCase()));
  const email = ((ownerHit ?? primary)?.emailAddress ?? "").toLowerCase() || null;
  const db = supabaseAdmin();

  // First visit creates the row; later visits leave plan and billing fields alone.
  // Only the first 100 sign-ups (counted in Clerk) get the 30 free days (Stavros, 2026-12-13). Later sign-ups
  // start with free_until = now, so they land on the paywall. Rows that already exist keep their terms.
  const existing = await db.from("members").select("clerk_user_id").eq("clerk_user_id", user.id).maybeSingle();
  if (existing.error) throw new Error(`members read: ${existing.error.message}`);
  if (!existing.data) {
    const free = Boolean(ownerHit) || (await grantsFreeTrial(user.id));
    const ins = await db.from("members").upsert(
      { clerk_user_id: user.id, email, ...(free ? {} : { free_trial: false, free_until: new Date().toISOString() }) },
      { onConflict: "clerk_user_id", ignoreDuplicates: true },
    );
    if (ins.error) throw new Error(`members insert: ${ins.error.message}`);
  }

  const r = await db.from("members").select("*").eq("clerk_user_id", user.id).single();
  if (r.error) throw new Error(`members read: ${r.error.message}`);
  let row = r.data as MemberRow;
  if (email && row.email !== email) {
    await db.from("members").update({ email, updated_at: new Date().toISOString() }).eq("clerk_user_id", user.id);
    row = { ...row, email };
  }

  const isOwner = Boolean(ownerHit);
  const tier = tierOf(row, isOwner);
  const freeDaysLeft = Math.max(0, Math.ceil((new Date(row.free_until).getTime() - Date.now()) / 86_400_000));
  return { ...row, tier, freeDaysLeft, isOwner };
}

// Seat counts (free spots from Clerk, $49 seats from Stripe) live in lib/billing/offer.ts getOffer().
