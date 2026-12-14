// Unit tests for the growth metrics math (lib/moonbag/growthCalc.ts). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeGrowth, phxDay, sourceOf, weekStart, type GMember } from "../lib/moonbag/growthCalc.ts";

const ids = { founding: "p49", standard: "p99", annual: "p399" };
const now = new Date("2026-12-20T19:00:00Z"); // Sun 12/20 noon Phoenix
const m = (id: string, p: Partial<GMember> = {}): GMember => ({
  clerk_user_id: id, email: `${id}@x.com`, plan: "free", status: "none", price_id: null, founding: false, free_trial: true,
  free_until: "2027-01-10T00:00:00Z", onboarded_at: null, referred_by: null, utm_source: null, utm_medium: null, utm_campaign: null,
  signup_referrer: null, mrr_usd: null, created_at: "2026-12-15T18:00:00Z", ...p,
});

test("Phoenix day and week start", () => {
  assert.equal(phxDay("2026-12-15T03:00:00Z"), "2026-12-14"); // 8 PM Phoenix the day before
  assert.equal(weekStart("2026-12-20"), "2026-12-14"); // Sunday -> Monday before
  assert.equal(weekStart("2026-12-14"), "2026-12-14");
});

test("sources read utm first, then the referrer", () => {
  assert.equal(sourceOf({ utm_source: "x", utm_campaign: "moonbagai", signup_referrer: null, referred_by: null }), "X · moonbagai");
  assert.equal(sourceOf({ utm_source: null, utm_campaign: null, signup_referrer: "t.co/abc", referred_by: null }), "X (untagged link)");
  assert.equal(sourceOf({ utm_source: null, utm_campaign: null, signup_referrer: null, referred_by: "ABC" }), "Referral code");
  assert.equal(sourceOf({ utm_source: null, utm_campaign: null, signup_referrer: null, referred_by: null }), "Direct / unknown");
});

test("owners excluded; plans, MRR, activation and churn", () => {
  const members = [
    m("owner", { email: "boss@x.com", plan: "pro", mrr_usd: 49 }),
    m("a", { plan: "pro", price_id: "p49", founding: true, mrr_usd: 49, onboarded_at: "2026-12-15T20:00:00Z", utm_source: "x", utm_campaign: "moonbagai" }),
    m("b", { plan: "pro", price_id: "p399", mrr_usd: 33.25, onboarded_at: "2026-12-19T20:00:00Z" }), // onboarded after 72h
    m("c", { free_trial: false, free_until: "2026-12-15T18:00:00Z" }),
    m("d", { created_at: "2026-12-20T15:00:00Z" }), // too new to judge activation
  ];
  const g = computeGrowth({
    members, ownerEmails: ["boss@x.com"], priceIds: ids, days: 7, now, offer: { freeLeft: 97, foundingLeft: 99, paidStripe: 2 },
    activity: [{ member_id: "a", day: "2026-12-16" }, { member_id: "c", day: "2026-12-15" }, { member_id: "owner", day: "2026-12-20" }],
    billing: [
      { member_id: "a", kind: "new", mrr_before: 0, mrr_after: 49, at: "2026-12-16T00:00:00Z" },
      { member_id: "b", kind: "new", mrr_before: 0, mrr_after: 33.25, at: "2026-12-17T00:00:00Z" },
      { member_id: "c", kind: "churn", mrr_before: 99, mrr_after: 0, at: "2026-12-18T00:00:00Z" },
    ],
  });
  assert.equal(g.signups.total, 4);
  assert.equal(g.plans.paying, 2);
  assert.equal(g.plans.founding_49, 1);
  assert.equal(g.plans.annual_399, 1);
  assert.equal(g.plans.no_free_window, 1);
  assert.equal(g.revenue.mrr, 82.25);
  assert.equal(g.revenue.new_mrr, 82.25);
  assert.equal(g.revenue.churned_mrr, 99);
  assert.equal(g.revenue.churn_count, 1);
  assert.equal(g.activation.eligible_total, 3); // d is under 72h old
  assert.equal(g.activation.activated_total, 1); // only a finished setup within 72h
  assert.equal(g.activation.returned_72h_pct, 33.3); // a came back on 12/16
  assert.equal(g.engagement.wau, 2); // owner activity not counted
  assert.equal(g.signups.by_source[0].source, "Direct / unknown");
  assert.equal(g.signups.daily.length, 7);
  assert.equal(g.engagement.weekly_levels_email.opens, null);
});
