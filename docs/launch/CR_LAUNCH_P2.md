# Change request: launch phase 2, accounts and billing

Date: 2026-12-11. Spec: `docs/PRODUCT_LAUNCH_SPEC.md` §5 and §12 phase 2.

## Before you push: one check (30 seconds)

This change makes the desk **fail shut**: if `MOONBAG_OWNER_EMAILS` is empty, nobody gets in, not even you.
Before pushing, make sure your email is in it:

1. vercel.com → your moonbag project → **Settings** → **Environment Variables**.
2. Find `MOONBAG_OWNER_EMAILS`. It should contain your login email (comma-separated if several).
3. If it's missing, add it for **Production** and save.

## What changed

**Already live in the database** (no action needed):
- `members` table (one row per member, row-level security on, service role only), with a 30-day free
  window (`free_until`), plan and billing fields, account size, risk, alerts flag, referral code.
- `stripe_events` table so each Stripe event is processed once.
- `member_founding_left()`: founding seats left of 100, counted from paying founding members.
- `member_tier()`: free, pro or expired.
- Free tier now matches your decision: **free = BTC only, live, for 30 days**. Other markets show only
  as names, plus which have a live setup right now (symbol and count, never prices). After day 30:
  the public scorecard and the upgrade offer. Pro: everything live. Tested: a free call returns 0
  non-BTC prices, levels or setups.

**Code (goes live when you push):**
- Desk gate fails shut when the owner list is empty (`lib/auth/owner.ts`).
- Sign-in now required for `/app` and `/welcome` (`middleware.ts`). `/dashboard` unchanged.
- New `/sign-up` page. Sign-in now lands on `/app` (owners get a "Desk" link there; links into
  `/dashboard` still return you to the desk).
- `getMember()` (`lib/member/member.ts`): the one place plans are checked. Desk owners count as Pro.
- Member shell: `/app` (BTC card, free days left, "N live setups on SOL, ETH... See them with Pro")
  and `/app/account` (plan, Go Pro monthly or yearly, Manage billing). Full member pages are phase 3.
- Stripe: `/api/stripe/checkout`, `/api/stripe/portal`, `/api/stripe/webhook`. The webhook verifies
  Stripe's signature and is the only thing that sets a member to Pro or back to free.
- Pricing logic: founding $49/month while seats remain; after that $99/month with an intro coupon
  ($49 for the first 3 months); yearly $399.
- `.env.example`: Stripe variable names (no values).

**Not touched:** `/dashboard` pages and data, the agent API, the landing page.

## Checks

- Type-check and production build pass.
- Webhook signature check tested: valid passes; tampered body, wrong secret, a 17-minute-old
  timestamp and a missing header all fail.
- Members tested in the database (and rolled back): new row gets 30 days and a referral code;
  past the window reads "expired"; a paying founding member takes a seat (100 → 99).
- Not yet tested: a real test-card checkout. That needs your Stripe test keys (below).

## Your steps, in order

### 1. Push (after the check at the top)

### 2. Clerk: open sign-up
1. dashboard.clerk.com → your Moonbag app → pick **Production** at the top.
2. Left menu: **Configure** → **Restrictions**.
3. **Sign-up mode** → **Public** → Save.

### 3. Stripe, in TEST mode first
Test mode has its own products, so the $49 product you made in live mode doesn't show there.

1. stripe.com dashboard → turn on **Test mode** (switch at the top right).
2. **Product catalog** → **+ Add product** → name "Moonbag Pro". Add three prices:
   $49 / month (founding), $99 / month, $399 / year. Save.
3. Open each price and copy its id (starts `price_`). You'll paste these in step 7.
4. **Product catalog** → **Coupons** → **+ New**: $50 off, duration **Repeating**, 3 months. Copy its id.
5. **Developers** → **Webhooks** → **+ Add endpoint**. URL: `https://www.moonbag.ai/api/stripe/webhook`
   (with www; the plain domain redirects and Stripe won't follow it). Events:
   `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`,
   `invoice.payment_failed`. Save, then **Reveal** the signing secret (starts `whsec_`).
6. **Settings** → **Billing** → **Customer portal** → turn it on; allow cancel, update payment
   method and switching plans. **Settings** → **Billing** → **Revenue recovery**: turn on Smart
   Retries and the failed-payment emails.
7. **Developers** → **API keys** → copy the **Secret key** (starts `sk_test_`).
8. Vercel → **Settings** → **Environment Variables** → add these for **Production**:
   `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_FOUNDING`, `STRIPE_PRICE_MONTHLY`,
   `STRIPE_PRICE_ANNUAL`, `STRIPE_COUPON_INTRO`. Then **Deployments** → latest → **Redeploy**.

Paste keys only into Vercel, never into chat.

### 4. Test it (5 minutes)
1. In a private browser window, go to `www.moonbag.ai/sign-up` and make a test account with a
   second email.
2. Open **Account** → **Monthly, $49** → pay with card `4242 4242 4242 4242`, any future date, any CVC.
3. Back on Account it should say **Pro** and **Founding member**. Tell me and I'll confirm the
   database side, then test cancel through **Manage billing**.

### At launch (phase 6)
Repeat step 3 in live mode with your real $49 product (add the $99 and $399 prices and the coupon),
swap the Vercel values to live ones, then one real $49 purchase and a refund.

## Files
- `supabase/migrations/20261211160000_launch_p2_members.sql`, `20261211161000_launch_p2_free_tier.sql` (new, applied)
- `lib/auth/owner.ts`, `middleware.ts`, `app/sign-in/[[...sign-in]]/page.tsx`, `lib/member/pub.ts`, `.env.example` (changed)
- `lib/member/member.ts`, `lib/billing/stripe.ts`, `app/api/stripe/{checkout,portal,webhook}/route.ts`,
  `app/sign-up/[[...sign-up]]/page.tsx`, `app/app/layout.tsx`, `app/app/page.tsx`, `app/app/account/page.tsx` (new)
- `docs/launch/CR_LAUNCH_P2.md` (this file)
