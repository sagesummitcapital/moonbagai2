// Minimal Stripe client over the REST API (no SDK dependency). Server only.
// Keys live in Vercel; see .env.example for the names. Test keys first, live keys only at launch.

import crypto from "node:crypto";

const API = "https://api.stripe.com/v1";

export function stripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

type Params = Record<string, string | number | boolean | undefined | null>;

/** Stripe wants form encoding with bracketed keys, e.g. line_items[0][price]. Pass them already flattened. */
function form(params: Params) {
  const b = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) b.append(k, String(v));
  return b;
}

export async function stripe<T = Record<string, unknown>>(method: "GET" | "POST", path: string, params: Params = {}, idempotencyKey?: string): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured (STRIPE_SECRET_KEY missing).");
  const qs = method === "GET" && Object.keys(params).length ? `?${form(params)}` : "";
  const res = await fetch(`${API}${path}${qs}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: method === "POST" ? form(params) : undefined,
    cache: "no-store",
  });
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Stripe ${method} ${path}: ${json.error?.message ?? res.status}`);
  return json;
}

/**
 * Verify a webhook's Stripe-Signature header against the raw body.
 * https://docs.stripe.com/webhooks#verify-manually : HMAC-SHA256 of `${t}.${body}` with the endpoint secret.
 */
export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, toleranceSec = 300): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.trim().split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > toleranceSec) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`, "utf8").digest("hex");
  const exp = Buffer.from(expected, "hex");
  return sigs.some((s) => {
    const got = Buffer.from(s, "hex");
    return got.length === exp.length && crypto.timingSafeEqual(got, exp);
  });
}

/**
 * Which price a new checkout uses (Stavros, 2026-12-13): $49/month while fewer than 100 people are paying
 * (counted in Stripe, lib/billing/offer.ts), $99/month after that. No intro coupon any more.
 * Annual is $399 either way and is not a founding price.
 */
export function pickPrice(interval: "month" | "year", founding: boolean) {
  if (interval === "year") return { price: PRICE_IDS.annual, founding: false };
  if (founding) return { price: PRICE_IDS.founding, founding: true };
  return { price: PRICE_IDS.standard, founding: false };
}

/**
 * The live Stripe prices (Stavros, 2026-12-13: "just use these existing prices since they are already built in").
 * Vercel env vars override them; the ids below are the defaults.
 *   founding  $49/month  "moonbag early access"
 *   standard  $99/month  "moonbag access"
 *   annual    $399/year  "moonbag access 1yr"
 */
export const PRICE_IDS = {
  founding: process.env.STRIPE_PRICE_FOUNDING || "price_1UlUWjCgR11ELg9JIGw7l8Rf",
  standard: process.env.STRIPE_PRICE_MONTHLY || "price_1UlUkBCgR11ELg9JPGIj8OVD",
  annual: process.env.STRIPE_PRICE_ANNUAL || "price_1UlUbgCgR11ELg9JZnx5mTXZ",
};

export type StripeSubscription = {
  id: string; customer: string; status: string; cancel_at_period_end: boolean;
  current_period_end?: number;
  items: { data: { price: { id: string; unit_amount?: number | null; recurring?: { interval?: string; interval_count?: number } | null }; quantity?: number; current_period_end?: number }[] };
  metadata: Record<string, string>;
};

/**
 * What one subscription is worth per month in dollars (growth metrics, #1621): the price's amount turned into a
 * monthly figure ($399/year → $33.25). Null when Stripe did not include the amount. Discounts are not subtracted.
 */
export function monthlyUsd(sub: Pick<StripeSubscription, "items">): number | null {
  let total = 0, known = false;
  for (const it of sub.items?.data ?? []) {
    const amt = it.price?.unit_amount;
    if (amt == null) continue;
    const every = Math.max(1, it.price.recurring?.interval_count ?? 1);
    const perMonth = { day: 30.4375, week: 4.348, month: 1, year: 1 / 12 }[it.price.recurring?.interval ?? "month"] ?? 1;
    total += ((amt / 100) * (it.quantity ?? 1) * perMonth) / every;
    known = true;
  }
  return known ? Math.round(total * 100) / 100 : null;
}

/** Subscription statuses that keep Pro on. past_due keeps access while Stripe retries the card. */
export const PRO_STATUSES = new Set(["active", "trialing", "past_due"]);
