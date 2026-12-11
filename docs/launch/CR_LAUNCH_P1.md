# Change request: launch phase 1, foundations

Date: 2026-12-11. Spec: `docs/PRODUCT_LAUNCH_SPEC.md` §12 phase 1.

## What changed

**Already live in the database** (applied to Supabase project `moonbag` on 2026-12-11). Nothing for you to
deploy; the database files below are the record of it.

1. **Security lockdown** (`supabase/migrations/20261211140000_launch_p1_lockdown.sql`)
   - Row-level security turned on for `lev_universe`, `rotation_scans`, `strategy_doc`, `agents`,
     `agent_runs`, `x_posts`, each with a service-role-only policy.
   - Bigger hole found and closed: the project's public key could read about 85 views (views ignore
     row-level security; this included `v_balance_sheet`, `v_daily_pnl`, `v_open_positions`) and run
     about 195 functions. All of that is now service role only.
   - New tables and functions made later are no longer handed to the public key by default.
   - After: 0 tables or views readable with the public key, 0 tables with row-level security off,
     0 functions the public key can run.
2. **Member-safe data layer** (`supabase/migrations/20261211150000_launch_p1_pub_functions.sql`)
   - `pub_today(tier)`, `pub_levels(tier)`, `pub_setups(tier)`, `pub_scorecard(days)`.
   - They read only market data and the two setup streams. Never trades, balances, accounts,
     journals, sizing, notes, mentor tables, X posts, BloFin sync, risk settings or your own plans.
   - Every stored string goes through `pub_clean()`, the database twin of `clean()`. It also strips
     your name and journal numbers.
   - Free tier: BTC live; every other asset as it stood 24 hours ago (levels, price, and setups only
     once 24 hours old, with the status they had then). Delayed items carry `delayed: true`.
     Free also gets `locked`: which symbols have a live setup right now, symbol and count only.
3. **Code** (`lib/member/pub.ts`, new): typed wrappers the member pages will use. No page uses
   them yet; nothing on the site changes.

**Not touched:** `/dashboard`, its data and logic, the agent API, the landing page.

## Checks

- Desk functions (`mb_today`, `mb_setups_page`, `mb_scorecard`, `mb_system_page`, `v_levels_board`)
  return the same data as the service role before and after.
- Every scheduled job (limit desk, candles, watchdog, sweep scan, Yahoo feed, invalidation, discipline)
  ran successfully after the change.
- Leak test on all seven outputs (today, levels and setups for free and pro, plus scorecard):
  no sizing, risk, quantities, accounts, balances, journals, notes, mentor names, your name, Grok or
  Claude. The only word matches were strategy names containing "breakout", the TradingView
  chart symbol `BLOFIN:LITUSDT.P` and the word "account" in the scorecard's own disclaimer.
- Free-tier test: 16 assets; every non-BTC price and levels row is at least 24 hours old; 49 setups
  returned, none non-BTC newer than 24 hours; BTC live (price stamped 13:45 UTC).
- Live URL: none checked. This phase has no page.

## The scorecard: last 90 days

Graded = filled and then hit the stop or the first target. "Missed" = the target traded before the
entry ever filled; those are not wins.

### Level limits (A and A+), the stream the spec's numbers came from

| | Graded | Target | Stop | Break-even | Net R | Avg R |
|---|---|---|---|---|---|---|
| A | 57 | 14 | 33 | 10 | -6.8 | -0.12 |
| A+ | 11 | 3 | 7 | 1 | -1.6 | -0.14 |
| **All** | **68** | 17 | 40 | 11 | **-8.3** | -0.12 |

Missed (target before fill): **340**. Expired unfilled: 28.

| Strategy | Graded | Net R | Missed |
|---|---|---|---|
| 4H swing level limit | 38 | -5.4 | 119 |
| Fib 0.75 retrace limit | 15 | -1.2 | 66 |
| Prior day high/low limit | 12 | +1.7 | 37 |
| Sweep plan limit (retired) | 3 | -3.4 | 115 |

| Month | Graded | Wins | Net R |
|---|---|---|---|
| Oct | 25 | 11 | -4.8 |
| Nov | 35 | 12 | -8.2 |
| Dec (to date) | 8 | 5 | +4.6 |

### Signal engine (setups actually sent to you, since 2026-11-22)

| Strategy | Status | Graded | Wins | Net R |
|---|---|---|---|---|
| 4H breakout with the daily trend (wide stop) | live | 11 | 8 | +12.9 |
| Limit ladder at 4H swing levels with the trend | live | 7 | 7 | +13.9 |
| Monday range breakout (BTC/ETH) | live | 3 | 2 | +3.0 |
| 4H 30-candle breakout, stop 2.0 ATR | testing | 3 | 1 | 0.0 |
| Prior-day sweep with the trend | retired | 3 | 0 | -3.2 |
| 4H 60-candle breakout, stop 2.0 ATR | testing | 2 | 0 | -2.0 |
| Daily 20-day breakout, stop 1.0 ATR | live | 1 | 0 | -1.0 |
| **All** | | **30** | **18** | **+23.5** |

By grade: A 20 graded, +9.6R; A+ 10 graded, +13.9R. By month: Nov 3 graded, -3.2R; Dec 27 graded, +26.7R.

**Read this before using the +23.5R anywhere.** All 30 graded signals were shorts, resolved over six
days in a falling market (BTC from about 57k to 46k). No strategy has 30 graded signals yet, which
is the bar the spec sets for featuring one by name. So nothing qualifies to be featured yet, and the
landing copy should not lead with this number.

### Lab (not sent, hypothetical, shown for transparency)

Biggest samples: Prior-day range sweep 309 graded, -48.1R (retired). Monday range sweep 87, +7.2R
(retired). 4H trend pullback 78, -8.3R. 4H 20-bar breakout 55, -28.1R. The live ladder strategy also
has 23 unsent graded at +30.7R, with 18 more that ran away before filling.

## What I recommend

1. **Sell the system, not the record.** The level limits are honestly negative (-8.3R on 68). The signal
   engine is positive but young and one-sided. The scorecard page shows both, with the losses.
2. **Strategy change request: entries are too deep.** 340 level limits (and 20 ladder signals) saw
   the target trade before the entry filled. That is five missed setups for every graded one. Testing
   a shallower entry (for example 0.25 ATR through the level instead of 0.5, or the level itself) on
   the stored setups would show whether the fill rate rises without the losses rising faster.
   This is a strategy-lab job, not part of the launch build; say the word and I'll scope it.
3. **One member decision for later:** should the scorecard show the level-limit stream at all once the
   signal engine has its own 30-trade record? My default is yes, both, because radical transparency is
   the pitch.

## What I need from you

1. **Confirm the free tier.** As built: on free, BTC is fully live in the app (levels, brief and
   setups); every other asset is 24 hours behind; email alerts are Pro only. The morning market brief
   (regime, bias, scenario) is live for free too. Yes, or change it?
2. Push this branch through GitHub Desktop when you're happy. Nothing on the site changes when it
   deploys; the database part is already live.

## Files

- `supabase/migrations/20261211140000_launch_p1_lockdown.sql` (new)
- `supabase/migrations/20261211150000_launch_p1_pub_functions.sql` (new)
- `lib/member/pub.ts` (new)
- `docs/launch/CR_LAUNCH_P1.md` (this file)
- `docs/PRODUCT_LAUNCH_SPEC.md` (the build brief, first commit)

## Undo

If anything on the desk breaks: the lockdown only removed public-key access, so the fix is a grant
back to `anon` on the one object involved. The `pub_*` functions are new and nothing else calls them.
