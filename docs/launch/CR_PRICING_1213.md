# CR — New pricing: first 100 free, $49 until 100 paying, then $99 (2026-12-13)

Stavros: "i only want it first 100 users to get freemium, from there I want to bump to paid only $49 until first 100 paid, then $99".

Replaces "$99/month with the first 3 months at $49" (intro coupon) and the Jan 31 founding deadline.

## Rules as built
- **Free tier** (live BTC for 30 days, then the public scorecard): the first 100 sign-ups only, counted from real Clerk accounts in sign-up order. Owner emails (`MOONBAG_OWNER_EMAILS`) don't count. Sign-up 101 onward gets no free window (`members.free_trial = false`, `free_until` = sign-up time) and lands on the Pro offer. Anyone who already has a members row keeps their terms.
- **Pro monthly:** $49 while fewer than 100 people are paying, counted live in Stripe (subscriptions that are active, trialing or past_due on the three Moonbag price ids). From the 100th paying subscriber on, new checkouts use the $99 price. $49 subscribers keep $49 while subscribed (Stripe keeps the price on the subscription). The intro coupon is no longer applied.
- **Annual:** $399/year, unchanged, not a founding price. Annual subscribers count toward the 100 paying.
- **Fallbacks:** if Clerk can't be read, the free count comes from the members table; if Stripe can't be read, the paid count comes from members.plan = 'pro' (the webhook's copy of Stripe). Shown prices are read from the live Stripe price ids, with 49/99/399 only as a fallback.

## Files
- `lib/billing/offer.ts` (new): `getOffer()` = freeLeft, freeOpen, paid, foundingLeft, founding, prices, monthly. 60-second cache for display; checkout reads fresh. `grantsFreeTrial()` decides the free window at first sign-in.
- `lib/member/member.ts`: first visit asks `grantsFreeTrial()`; `foundingSeatsLeft()` removed (the DB function `member_founding_left()` is left in place, unused).
- `lib/billing/stripe.ts` `pickPrice()` and `app/api/stripe/checkout/route.ts`: no coupon; $49 vs $99 from the live Stripe count.
- `app/api/offer/route.ts` (new, public): the offer as JSON, for the navbar on static pages and for Grok.
- Copy that switches by itself when the free spots run out: homepage hero, pricing heading, pricing cards (Free card shows "N of 100 spots left", then becomes a "Track record" card), FAQ, final CTA, sticky phone button, navbar, track record, contact, sign-up page. Member side: `ProOffer` ("N of 100 seats left at $49"), Account plan text, welcome, `Expired` ("The 100 free spots are taken" for no-trial members).
- `app/layout.tsx`: share description no longer says "Start free for 30 days" (static text can't switch).
- `lib/feedback/triage.ts`, `docs/AGENT_API.md` (Grok), `.env.example`.

## Database (applied live 2026-12-13)
- `supabase/migrations/20261213160000_members_free_trial_flag.sql`: `members.free_trial boolean not null default true`.

## Stavros: to do
1. Push this in GitHub Desktop.
2. Uses the existing live Stripe prices (Stavros: "just use these existing prices"), built in as defaults in `lib/billing/stripe.ts` PRICE_IDS:
   - `STRIPE_PRICE_FOUNDING` = `price_1UlUWjCgR11ELg9JIGw7l8Rf` ($49/month, "moonbag early access")
   - `STRIPE_PRICE_MONTHLY` = `price_1UlUkBCgR11ELg9JPGIj8OVD` ($99/month, "moonbag access")
   - `STRIPE_PRICE_ANNUAL` = `price_1UlUbgCgR11ELg9JZnx5mTXZ` ($399/year, "moonbag access 1yr")
3. Vercel → Settings → Environment Variables: set the three values above (or delete them, the defaults are the same). Delete `STRIPE_COUPON_INTRO`. Redeploy.
4. If you refund the $49 test purchase, also **cancel that subscription**, or it counts as one of the 100 paying seats.

## Open
- Annual stays $399 (decided 2026-12-13), even after monthly goes to $99.
- Seat 100 is decided at checkout time, so two people paying in the same minute could both get $49. Acceptable at this size.
