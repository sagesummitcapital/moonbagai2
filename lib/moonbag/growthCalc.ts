// Growth metrics math (journal #1621; Stavros 2026-12-13: "a full dashboard for metrics that i can review as user count grows").
// Pure functions, no imports: used by lib/moonbag/growth.ts (loader), GET /api/moonbag/metrics and `npm test`.
// Real data only: a figure that is not tracked yet is null, never estimated.
//
// Definitions (said on the dashboard and in the API's `definitions` field):
//   sign-up    = a members row (created the first time someone signs in), owners excluded
//   source     = first touch: utm_source/utm_campaign, else the referring site, else a referral code, else "direct"
//   activation = finished onboarding (welcome setup: venue, account size, risk) within 72 hours of signing up
//   returned   = active again on a later day within 72 hours of signing up
//   active     = opened any member page that day (one member_activity row per member per Phoenix day)
//   paying     = plan 'pro' (Stripe status active, trialing or past_due, written by the webhook)
//   MRR        = sum of each paying member's monthly price ($399/year counts as $33.25/month)

export type GMember = {
  clerk_user_id: string; email: string | null; plan: string; status: string | null; price_id: string | null; founding: boolean | null;
  free_trial: boolean | null; free_until: string | null; onboarded_at: string | null; referred_by: string | null;
  utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; signup_referrer: string | null;
  mrr_usd: number | null; created_at: string;
};
export type GActivity = { member_id: string; day: string };
export type GBilling = { member_id: string; kind: "new" | "churn" | "change"; mrr_before: number | null; mrr_after: number | null; at: string };
export type PriceIds = { founding: string; standard: string; annual: string };
export type OfferNums = { freeLeft: number | null; foundingLeft: number | null; paidStripe: number | null } | null;

const DAY = 86_400_000;
const TZ = "America/Phoenix";

/** Calendar day in Phoenix (UTC−7 all year, no daylight saving). */
export const phxDay = (d: Date | string) => new Date(new Date(d).getTime() - 7 * 3_600_000).toISOString().slice(0, 10);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** Monday of the Phoenix week that holds `day`. */
export const weekStart = (day: string) => {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
};
const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
const rate = (n: number, of: number) => (of > 0 ? round((n / of) * 100) : null);
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Where a sign-up came from, in words. */
export function sourceOf(m: Pick<GMember, "utm_source" | "utm_campaign" | "signup_referrer" | "referred_by">): string {
  const src = (m.utm_source ?? "").toLowerCase();
  const camp = (m.utm_campaign ?? "").toLowerCase();
  if (src) {
    const name = ["x", "twitter", "t.co"].includes(src) ? "X" : src;
    return camp ? `${name} · ${camp}` : name;
  }
  const ref = (m.signup_referrer ?? "").toLowerCase();
  if (ref) {
    const host = ref.split("/")[0].replace(/^www\./, "");
    if (host === "t.co" || host === "x.com" || host === "twitter.com") return "X (untagged link)";
    if (host.includes("google.")) return "Google";
    return host;
  }
  if (m.referred_by) return "Referral code";
  return "Direct / unknown";
}

export function planOf(m: GMember, ids: PriceIds): "founding" | "standard" | "annual" | "other_paid" | "free_active" | "free_expired" | "no_free_window" {
  if (m.plan === "pro") {
    if (m.price_id === ids.annual) return "annual";
    if (m.price_id === ids.founding || (m.founding && m.price_id !== ids.standard)) return "founding";
    if (m.price_id === ids.standard) return "standard";
    return "other_paid";
  }
  if (m.free_trial === false) return "no_free_window";
  return m.free_until && Date.parse(m.free_until) > Date.now() ? "free_active" : "free_expired";
}

export type GrowthMetrics = ReturnType<typeof computeGrowth>;

export function computeGrowth(input: {
  members: GMember[]; activity: GActivity[]; billing: GBilling[]; ownerEmails: string[]; priceIds: PriceIds;
  offer: OfferNums; days: number; now?: Date;
}) {
  const now = input.now ?? new Date();
  const days = Math.max(1, Math.min(365, Math.round(input.days)));
  const owners = new Set(input.ownerEmails.map((e) => e.toLowerCase()));
  const members = input.members.filter((m) => !owners.has((m.email ?? "").toLowerCase()));
  const ids = new Set(members.map((m) => m.clerk_user_id));
  const activity = input.activity.filter((a) => ids.has(a.member_id));
  const billing = input.billing.filter((b) => ids.has(b.member_id));
  const today = phxDay(now);
  const since = (n: number) => now.getTime() - n * DAY;
  const inLast = (iso: string, n: number) => Date.parse(iso) >= since(n);

  // ---- sign-ups
  const daily: { day: string; n: number }[] = [];
  for (let i = days - 1; i >= 0; i--) daily.push({ day: addDays(today, -i), n: 0 });
  const dayIdx = new Map(daily.map((d, i) => [d.day, i]));
  const weeklyMap = new Map<string, number>();
  for (const m of members) {
    const d = phxDay(m.created_at);
    const i = dayIdx.get(d);
    if (i != null) daily[i].n++;
    const w = weekStart(d);
    weeklyMap.set(w, (weeklyMap.get(w) ?? 0) + 1);
  }
  const weekly = [...weeklyMap.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-26).map(([week_start, n]) => ({ week_start, n }));

  const bySource = new Map<string, { n: number; window: number; paying: number }>();
  for (const m of members) {
    const k = sourceOf(m);
    const row = bySource.get(k) ?? { n: 0, window: 0, paying: 0 };
    row.n++;
    if (inLast(m.created_at, days)) row.window++;
    if (m.plan === "pro") row.paying++;
    bySource.set(k, row);
  }
  const by_source = [...bySource.entries()]
    .map(([source, r]) => ({ source, total: r.n, in_window: r.window, paying: r.paying, paying_pct: rate(r.paying, r.n) }))
    .sort((a, b) => b.total - a.total);

  // ---- plans
  const counts = { founding: 0, standard: 0, annual: 0, other_paid: 0, free_active: 0, free_expired: 0, no_free_window: 0 };
  for (const m of members) counts[planOf(m, input.priceIds)]++;
  const paying = counts.founding + counts.standard + counts.annual + counts.other_paid;

  // ---- activation (only sign-ups at least 72h old can be judged)
  const act = new Map<string, Set<string>>();
  for (const a of activity) {
    const s = act.get(a.member_id) ?? new Set<string>();
    s.add(a.day);
    act.set(a.member_id, s);
  }
  const eligible = members.filter((m) => Date.parse(m.created_at) <= since(3));
  const eligibleWindow = eligible.filter((m) => Date.parse(m.created_at) >= since(days + 3));
  const activated = (m: GMember) => m.onboarded_at != null && Date.parse(m.onboarded_at) - Date.parse(m.created_at) <= 3 * DAY;
  const returned = (m: GMember) => {
    const d0 = phxDay(m.created_at);
    const d3 = phxDay(new Date(Date.parse(m.created_at) + 3 * DAY));
    return [...(act.get(m.clerk_user_id) ?? [])].some((d) => d > d0 && d <= d3);
  };

  // ---- conversion
  const newEvents = billing.filter((b) => b.kind === "new");
  const firstPaid = new Map<string, number>();
  for (const b of newEvents) {
    const t = Date.parse(b.at);
    if (!firstPaid.has(b.member_id) || t < firstPaid.get(b.member_id)!) firstPaid.set(b.member_id, t);
  }
  const daysToConvert: number[] = [];
  for (const m of members) {
    const t = firstPaid.get(m.clerk_user_id);
    if (t != null) daysToConvert.push((t - Date.parse(m.created_at)) / DAY);
  }
  const freeCohort = members.filter((m) => m.free_trial !== false);
  const freeConverted = freeCohort.filter((m) => m.plan === "pro" || firstPaid.has(m.clerk_user_id));
  const freeEnded = freeCohort.filter((m) => m.free_until && Date.parse(m.free_until) <= now.getTime());
  const freeEndedConverted = freeEnded.filter((m) => m.plan === "pro" || firstPaid.has(m.clerk_user_id));

  // ---- revenue
  const payingRows = members.filter((m) => m.plan === "pro");
  const mrrKnown = payingRows.filter((m) => m.mrr_usd != null);
  const mrr = mrrKnown.reduce((s, m) => s + Number(m.mrr_usd), 0);
  const win = billing.filter((b) => inLast(b.at, days));
  const newMrr = win.filter((b) => b.kind === "new").reduce((s, b) => s + Number(b.mrr_after ?? 0), 0);
  const churned = win.filter((b) => b.kind === "churn");
  const churnedMrr = churned.reduce((s, b) => s + Number(b.mrr_before ?? 0), 0);
  const expansion = win.filter((b) => b.kind === "change").reduce((s, b) => s + Number(b.mrr_after ?? 0) - Number(b.mrr_before ?? 0), 0);
  const payingAtStart = paying - win.filter((b) => b.kind === "new").length + churned.length;

  // ---- engagement
  const activeIn = (n: number) => {
    const from = addDays(today, -(n - 1));
    const s = new Set<string>();
    for (const a of activity) if (a.day >= from && a.day <= today) s.add(a.member_id);
    return s.size;
  };
  // Cohorts by sign-up week: share of the cohort active in week 0, 1, 2 ... after it (up to 8 weeks).
  const cohortMap = new Map<string, GMember[]>();
  for (const m of members) {
    const w = weekStart(phxDay(m.created_at));
    cohortMap.set(w, [...(cohortMap.get(w) ?? []), m]);
  }
  const thisWeek = weekStart(today);
  const cohorts = [...cohortMap.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12).map(([week_start, ms]) => {
    const weeks: (number | null)[] = [];
    for (let k = 0; k < 9; k++) {
      const ws = addDays(week_start, 7 * k);
      if (ws > thisWeek) { weeks.push(null); continue; }
      const we = addDays(ws, 6);
      const n = ms.filter((m) => [...(act.get(m.clerk_user_id) ?? [])].some((d) => d >= ws && d <= we)).length;
      weeks.push(rate(n, ms.length));
    }
    return { week_start, size: ms.length, active_pct_by_week: weeks };
  });

  return {
    as_of: now.toISOString(),
    window_days: days,
    timezone: TZ,
    signups: {
      total: members.length,
      today: daily[daily.length - 1]?.n ?? 0,
      last_7d: members.filter((m) => inLast(m.created_at, 7)).length,
      last_30d: members.filter((m) => inLast(m.created_at, 30)).length,
      in_window: members.filter((m) => inLast(m.created_at, days)).length,
      daily,
      weekly,
      by_source,
      tagged_pct: rate(members.filter((m) => m.utm_source || m.signup_referrer).length, members.length),
    },
    plans: {
      paying,
      founding_49: counts.founding,
      standard_99: counts.standard,
      annual_399: counts.annual,
      other_paid: counts.other_paid,
      free_active: counts.free_active,
      free_expired: counts.free_expired,
      no_free_window: counts.no_free_window,
      free_spots_left: input.offer?.freeLeft ?? null,
      founding_spots_left: input.offer?.foundingLeft ?? null,
      paying_in_stripe: input.offer?.paidStripe ?? null,
    },
    activation: {
      event: "finished onboarding within 72 hours of sign-up",
      eligible_total: eligible.length,
      activated_total: eligible.filter(activated).length,
      rate_pct: rate(eligible.filter(activated).length, eligible.length),
      rate_pct_window: rate(eligibleWindow.filter(activated).length, eligibleWindow.length),
      returned_72h_pct: rate(eligible.filter(returned).length, eligible.length),
    },
    conversion: {
      converted_total: members.filter((m) => m.plan === "pro" || firstPaid.has(m.clerk_user_id)).length,
      free_to_pro_pct: rate(freeConverted.length, freeCohort.length),
      free_ended_to_pro_pct: rate(freeEndedConverted.length, freeEnded.length),
      median_days_to_convert: daysToConvert.length ? round(median(daysToConvert)!, 1) : null,
      trial_to_paid_pct: null as number | null,
    },
    revenue: {
      mrr: payingRows.length ? round(mrr, 2) : 0,
      mrr_complete: mrrKnown.length === payingRows.length,
      arr: payingRows.length ? round(mrr * 12, 2) : 0,
      arpu: paying ? round(mrr / Math.max(1, mrrKnown.length), 2) : null,
      new_mrr: round(newMrr, 2),
      expansion_mrr: round(expansion, 2),
      churned_mrr: round(churnedMrr, 2),
      net_new_mrr: round(newMrr + expansion - churnedMrr, 2),
      new_paying: win.filter((b) => b.kind === "new").length,
      churn_count: churned.length,
      churn_rate_pct: rate(churned.length, Math.max(0, payingAtStart)),
    },
    engagement: {
      dau: activeIn(1),
      wau: activeIn(7),
      mau: activeIn(30),
      wau_pct_of_members: rate(activeIn(7), members.length),
      cohorts,
      weekly_levels_email: { sent: null as number | null, opens: null as number | null, clicks: null as number | null },
    },
    definitions: {
      signup: "a members row, created the first time someone signs in; owners excluded",
      source: "first touch: utm_source · utm_campaign, else the referring site, else a referral code, else direct",
      activation: "finished onboarding (welcome setup) within 72 hours of signing up; only sign-ups older than 72h count",
      returned_72h: "opened a member page again on a later day within 72 hours of signing up",
      active: "opened any member page that day (Phoenix time)",
      paying: "Stripe subscription active, trialing or past_due",
      mrr: "sum of monthly prices of paying members; annual = price / 12; discounts not subtracted",
      churn_rate: "paying members lost in the window / paying members at the start of the window",
      trial_to_paid: "null: Stripe trials are not used (the free 30 days need no card)",
      weekly_levels_email: "null: the weekly levels email is not built yet",
    },
  };
}
