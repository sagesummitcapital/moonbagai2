# CR — Launch phase 6a: new product site and sign-up fixes

Status: built, `next build` passes, **not pushed yet**. No database changes.

## Homepage (www.moonbag.ai)

New page, built around what Stavros is selling: the strategy engine that discovers, tests, promotes and retires strategies.

- Hero: "The trading system that tests itself." Sign up ("Get BTC free for 30 days") is the main button, with Log in next to it. Founding seats left shown live.
- Live BTC card: price, 24h change, nearest level above and below, status, with the price time and the time levels were marked.
- "How the engine works": Discover, Test, Promote, Retire.
- "The lab, in public": every strategy from the last 90 days with its status (live, testing, retired), graded count, wins and net R. Losing and retired strategies are shown the same way as the rest. Strategies under 30 graded setups carry a "small sample" tag.
- What you get (levels, setups, scorecard), proof section with both setup streams side by side (the signal engine is never shown without the level-limit result next to it), three steps, Free vs Pro pricing, FAQ, final call, disclaimer.
- Every number is live from the member-safe data layer and refreshes every minute. If the data can't load, the section says it's updating instead of showing a number.
- The waitlist buttons are gone site-wide. "Log in" goes to /sign-in (then /app), no longer /dashboard. Owners reach the desk from the Desk tab inside the app.
- Page title and share text updated to the new positioning.

New public page **/track-record**: the full 90-day scorecard, same data members see.

## Sign-up and the app

- /sign-up and /sign-in: if you're already signed in, you're sent straight on (to /welcome or /app). Before, Clerk's form showed nothing for a signed-in visitor, which left a near-blank page.
- After sign-up, Clerk is forced to /welcome (the dashboard setting pointed at the homepage).
- A green "Go Pro" button now sits in the app header for every non-Pro member, and the Pro offer moved to the top of Account, right under the plan. All upgrade links jump straight to it.

## Files

- `app/page.tsx` (rewritten), `app/track-record/page.tsx` (new), `app/components/SignUpCta.tsx` (new)
- `app/components/Navbar.tsx`, `Footer.tsx`, `Hero.tsx`, `Beta.tsx`, `FinalCTA.tsx` (waitlist removed)
- `app/layout.tsx` (title and share text)
- `app/sign-in/[[...sign-in]]/page.tsx`, `app/sign-up/[[...sign-up]]/page.tsx`
- `app/app/layout.tsx`, `app/app/account/page.tsx`, `app/app/_components/{ProOffer,ui,Expired}.tsx`

## Checked

Build passes. Homepage rendered locally on desktop and phone width (no sideways scrolling). Locally there is no database key, so the live sections were checked only for their "updating" fallback; the real numbers appear once deployed.

## What Stavros does

1. GitHub Desktop: commit all and push to main.
2. Open www.moonbag.ai on your phone and check the homepage reads right.
3. In a private window, sign up with a non-owner email, tap Go Pro, pay $49. Tell me, and I'll check the record before you refund it.
