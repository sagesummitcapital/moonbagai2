# Change request: launch phase 3, member pages

Date: 2026-12-11. Spec: `docs/PRODUCT_LAUNCH_SPEC.md` §8 "Member app" and §12 phase 3.
Push together with phase 2 (`docs/launch/CR_LAUNCH_P2.md`); do its owner-email check first.

## What changed (code only, nothing in the database)

- **Today** (`/app`): market read (regime, bias, scenario, what changes the view, red-folder day),
  BTC card (price, 24h change, nearest level above and below, timestamps), live setups, other markets.
- **Levels** (`/app/levels`): tabs for Crypto, Stocks and Gold; every level with distance from price;
  "Levels and market read, no stock trade signals yet" note on Stocks.
- **Setups** (`/app/setups`): an entry card per setup (side, grade, entry, stop, target, plan R, why,
  when it's off, strategy, time posted). Live now plus everything graded in the last 14 days.
- **Scorecard** (`/app/scorecard`): the full track record with filters for 30, 90 or 180 days and
  for the signal engine or the level limits. By strategy (small samples flagged), by grade, by month,
  latest graded, and the lab as hypothetical. Open to expired members too.
- **Account**: account size and risk per trade (default 1%), used by the position sizer.
- Phone-first header: a scrollable row of tabs.

## Tiering (enforced in the database, see phase 2)

- Free sees BTC only. Each section has one upgrade button, not one per row.
- Paywall moments built: (1) "3 live setups on SOL, ETH, XAU. See them now with Pro" on Today and
  Setups; (3) "Size it for my account (Pro)" on every live setup card. (2) alerts arrive with the
  alert emails in phase 6; (4) end of onboarding arrives in phase 5.
- Expired (past 30 days): every page shows the upgrade screen except Scorecard and Account.
- Owners (your email) count as Pro and get a "Desk" tab.

## Checks

- Type-check and production build pass; all five member routes build.
- Member pages import only the `pub_*` wrappers, `getMember()` and the formatting helpers. The only
  database write is the account size and risk on your own member row.
- Every stored string shown passes through `clean()`.
- **Not yet seen in a browser.** Signing in needs a real account, so the first look is yours after
  the push: open `/app` on your phone. Tell me anything that looks off.

## Files
- New: `app/app/_components/{ui.tsx,Expired.tsx,ScorecardView.tsx}`, `app/app/actions.ts`,
  `app/app/levels/page.tsx`, `app/app/setups/page.tsx`, `app/app/scorecard/page.tsx`
- Changed: `app/app/page.tsx`, `app/app/layout.tsx`, `app/app/account/page.tsx`
