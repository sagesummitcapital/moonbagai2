# CR — Launch phase 5: onboarding and partner links

Spec: `docs/PRODUCT_LAUNCH_SPEC.md` §5, §8. Status: **database part live** (applied 2026-12-11); code built, `next build` passes, **not pushed yet**.

## What changes for a new member

1. After sign-up they land on **/welcome**, four short steps, each with "Skip this step", plus "Skip setup" at the top:
   1. Where do you trade? Prop firm (Breakout link), crypto exchange (BloFin link), or "I'm already set up". Saves `venue_choice`.
   2. Your charts: three lines on drawing Moonbag levels on any chart, plus a TradingView link.
   3. Your account: account size and risk per trade (default 1%). Feeds the position sizer.
   4. Alerts: email on or off. For free members it says live setup emails are Pro and they get a weekly recap.
   Then "You're set": the Pro offer (founding seats left, monthly or yearly) with **Continue free** as a clear second button.
2. Free members who haven't finished or skipped onboarding are sent to /welcome when they open Today. Pro members and owners never are.
3. Account page gains an Alerts on/off setting. The Pro offer is now one shared component used on Account and at the end of onboarding.

## Partner links

- New table `affiliate_links` (breakout, blofin, tradingview). They start as the plain main-site URLs, as Stavros asked, so they are **not** labelled as affiliate links.
- Every partner link goes through `/go/<key>?p=<placement>`, which logs a row in `affiliate_clicks` (key, member if signed in, placement, time) and redirects.
- When a code is approved, one line in Supabase swaps it everywhere and turns on the "(affiliate link)" label:
  `update affiliate_links set url = 'https://…your link…', is_affiliate = true, updated_at = now() where key = 'blofin';`
  (I can do this for you: send me the link, it is not a secret.)

## Files

- `supabase/migrations/20261211180000_launch_p5_affiliates.sql` (applied)
- `app/welcome/layout.tsx`, `app/welcome/page.tsx`, `app/welcome/actions.ts` (new)
- `app/go/[key]/route.ts`, `lib/member/links.ts` (new)
- `app/app/_components/ProOffer.tsx` (new), `app/app/account/page.tsx`, `app/app/actions.ts`, `app/app/page.tsx`
- `app/sign-up/[[...sign-up]]/page.tsx`: after sign-up go to /welcome instead of /app
- `middleware.ts`: Clerk also runs on `/go/*` (still public) so a click can carry the member id

Desk (`/dashboard`, `/api/moonbag/*`) untouched.

## Not checked yet

The "under a minute on a phone" test needs a real sign-up on the live site after this is pushed. Plan: Stavros signs up with a second email on his phone and times it.

## What Stavros does

1. In GitHub Desktop, commit the files above and push to main.
2. On your phone, sign up at www.moonbag.ai/sign-up with a second email, go through the four steps, and tell me roughly how long it took and anything that felt confusing.
