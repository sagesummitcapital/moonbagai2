// The live offer: who still gets the free tier and what Pro costs today. Server only.
//
// Pricing (Stavros, 2026-12-13), replaces "$99 with the first 3 months at $49":
//   - Free tier (live BTC for 30 days, then the public scorecard) for the first 100 sign-ups only, counted in Clerk.
//     Sign-ups after that go straight to the paywall.
//   - Pro is $49/month until there are 100 paying subscribers, counted in Stripe; $99/month after that.
//     A $49 subscriber keeps $49 while the subscription stays active (Stripe keeps the price on the subscription).
//   - Annual stays $399/year for now (flagged to Stavros: at $99/month it is a 66% discount).
// Owners (MOONBAG_OWNER_EMAILS) never count toward the free spots.
// Display numbers are cached for 60 seconds per server instance; checkout and sign-up decisions read fresh.

import { clerkClient } from "@clerk/nextjs/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ownerEmails } from "@/lib/auth/owner";
import { PRICE_IDS, PRO_STATUSES, stripe, stripeConfigured } from "./stripe";

export const FREE_SPOTS = 100;
export const FOUNDING_SEATS = 100;
/** Fallback prices when Stripe can't be read. The live amounts come from the Stripe price ids. */
const DEFAULT_PRICES = { founding: 49, standard: 99, annual: 399 };

export type Offer = {
  /** Free spots left of 100, or null if neither Clerk nor the database could be read. */
  freeLeft: number | null;
  /** True while new sign-ups still get the 30 free days. */
  freeOpen: boolean;
  /** Paying subscribers (active, trialing or past_due) on the Moonbag prices. */
  paid: number | null;
  /** $49 seats left of 100. */
  foundingLeft: number | null;
  /** True while new monthly subscribers pay the $49 price. */
  founding: boolean;
  prices: { founding: number; standard: number; annual: number };
  /** What a new member pays per month today. */
  monthly: number;
};

// ---------- free spots (Clerk) ----------

/** The first 100 non-owner Clerk users by sign-up time: they get the free tier. */
async function freeCohort(): Promise<string[]> {
  const owners = ownerEmails();
  const client = await clerkClient();
  const ids: string[] = [];
  for (let offset = 0; ids.length < FREE_SPOTS && offset < 1000; offset += 200) {
    const page = await client.users.getUserList({ orderBy: "+created_at", limit: 200, offset });
    for (const u of page.data) {
      const owner = u.emailAddresses.some((e) => owners.includes(e.emailAddress.toLowerCase()));
      if (!owner) ids.push(u.id);
      if (ids.length >= FREE_SPOTS) break;
    }
    if (page.data.length < 200) break;
  }
  return ids;
}

/** Database fallback: members who got the free window (owners excluded). */
async function freeTakenFromDb(): Promise<number> {
  const owners = ownerEmails();
  const r = await supabaseAdmin().from("members").select("email").eq("free_trial", true);
  if (r.error) throw new Error(`members free count: ${r.error.message}`);
  return (r.data ?? []).filter((m) => !owners.includes((m.email ?? "").toLowerCase())).length;
}

/**
 * Should this new member get the 30 free days? Called once, when their members row is first created.
 * Reads Clerk fresh; if Clerk can't be read, falls back to the database count.
 */
export async function grantsFreeTrial(clerkUserId: string): Promise<boolean> {
  try {
    const cohort = await freeCohort();
    return cohort.length < FREE_SPOTS || cohort.includes(clerkUserId);
  } catch {
    return (await freeTakenFromDb()) < FREE_SPOTS;
  }
}

async function freeLeftNow(): Promise<number | null> {
  try {
    return Math.max(0, FREE_SPOTS - (await freeCohort()).length);
  } catch {
    try { return Math.max(0, FREE_SPOTS - (await freeTakenFromDb())); } catch { return null; }
  }
}

// ---------- paid seats (Stripe) ----------

const priceIds = () => [PRICE_IDS.founding, PRICE_IDS.standard, PRICE_IDS.annual];

type SubList = { data: { id: string; status: string; items: { data: { price: { id: string } }[] } }[]; has_more: boolean };

/** Paying subscribers on the Moonbag prices, straight from Stripe. Stops counting at 1,000. */
async function paidFromStripe(): Promise<number> {
  const ids = new Set(priceIds());
  let n = 0, after: string | undefined;
  for (let i = 0; i < 10; i++) {
    const page = await stripe<SubList>("GET", "/subscriptions", { status: "all", limit: 100, starting_after: after });
    for (const s of page.data) {
      if (PRO_STATUSES.has(s.status) && s.items.data.some((it) => ids.has(it.price.id))) n++;
    }
    if (!page.has_more || !page.data.length) break;
    after = page.data[page.data.length - 1].id;
  }
  return n;
}

/** Database fallback: paying members as last written by the Stripe webhook. */
async function paidFromDb(): Promise<number> {
  const r = await supabaseAdmin().from("members").select("clerk_user_id", { count: "exact", head: true }).eq("plan", "pro");
  if (r.error) throw new Error(`members pro count: ${r.error.message}`);
  return r.count ?? 0;
}

async function paidNow(): Promise<number | null> {
  if (stripeConfigured()) {
    try { return await paidFromStripe(); } catch { /* fall through */ }
  }
  try { return await paidFromDb(); } catch { return null; }
}

/** Live amounts of the three Stripe prices, so the site never shows a figure Stripe won't charge. */
async function pricesNow(): Promise<Offer["prices"]> {
  const out = { ...DEFAULT_PRICES };
  if (!stripeConfigured()) return out;
  const map: [keyof typeof out, string | undefined][] = [
    ["founding", PRICE_IDS.founding], ["standard", PRICE_IDS.standard], ["annual", PRICE_IDS.annual],
  ];
  await Promise.all(map.map(async ([k, id]) => {
    if (!id) return;
    try {
      const p = await stripe<{ unit_amount: number | null }>("GET", `/prices/${id}`);
      if (p.unit_amount != null) out[k] = p.unit_amount / 100;
    } catch { /* keep the default */ }
  }));
  return out;
}

// ---------- the offer ----------

let cache: { at: number; offer: Offer } | null = null;

/** The offer as of now. `fresh` skips the 60-second cache (checkout uses it to pick the price). */
export async function getOffer(fresh = false): Promise<Offer> {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.offer;
  const [freeLeft, paid, prices] = await Promise.all([freeLeftNow(), paidNow(), pricesNow()]);
  const foundingLeft = paid == null ? null : Math.max(0, FOUNDING_SEATS - paid);
  // Unknown counts keep today's terms on screen rather than hiding the offer.
  const founding = foundingLeft == null ? true : foundingLeft > 0;
  const offer: Offer = {
    freeLeft, freeOpen: freeLeft == null ? true : freeLeft > 0,
    paid, foundingLeft, founding, prices,
    monthly: founding ? prices.founding : prices.standard,
  };
  cache = { at: Date.now(), offer };
  return offer;
}

/** Same as getOffer() but never throws (public pages). */
export async function getOfferSafe(): Promise<Offer | null> {
  try { return await getOffer(); } catch { return null; }
}
