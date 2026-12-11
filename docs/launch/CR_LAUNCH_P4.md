# CR — Launch phase 4: gold and stock levels

Spec: `docs/PRODUCT_LAUNCH_SPEC.md` §6. Status: **database side is live** (applied 2026-12-11). No app code changed in this phase; the Levels and Today pages built in phase 3 pick the new markets up on their own once phases 2 and 3 are pushed.

## What members get

- **Gold (XAU)**: the same time-based levels as crypto (monthly open, prior month open/close, weekly open, prior week high/low, Monday range, prior day high/low, 5-day range). Price from the BloFin XAU-USDT feed every 15 minutes, the same feed the desk already uses.
- **Starter stocks**: SPY, QQQ, GLD, NVDA, TSLA, PLTR, AMZN, MSFT, GOOG. Same level types, built from Yahoo Finance daily and hourly bars. Price is the latest hourly print, refreshed every hour; outside US market hours it shows the 4pm close with its time.
- Every row carries the price time and the time the levels were computed.
- Stocks note on the page: "Levels and market read. No stock trade signals yet."
- Today page now also lists gold, SPY and QQQ next to ETH, SOL, BCH and NEAR.
- Free members still see BTC only. Gold and stocks appear to them as names in the "unlock" list, with no prices or levels.

## How it is built (and why it differs from the spec's wording)

The spec said "extend the daily levels refresh". The desk's levels table (`mb_levels`) feeds the owner board, and its refresh retires any asset it does not list, so touching it would change the desk (hard rule 1). Instead:

- New table `market_levels`, same shape as `mb_levels`, service-role only.
- New function `mkt_levels_refresh()` builds gold and stock levels into it.
- Two new scheduled jobs: `mkt_yahoo_starter` (:53 every hour, fetches the 9 stocks from Yahoo) and `mkt_levels_refresh` (:57 every hour).
- `pub_asset_levels`, `pub_levels` and `pub_today` now read both tables.
- The starter stocks are **not** added to the desk's `market_symbols` list.

Checked after applying: desk board still 16 rows, desk levels unchanged; anon cannot read `market_levels` or run the new function; free tier returns 0 stock and 0 gold rows.

## Snapshot on 2026-12-11 (14:25 UTC, before the US open)

| Market | Price | Price time | Status |
|---|---|---|---|
| Gold | 3,721.99 | 14:15 UTC | Wait |
| SPY | 703.50 | Dec 10 close | At level (5-day range low) |
| QQQ | 632.60 | Dec 10 close | At level (5-day range low) |
| NVDA | 125.57 | Dec 10 close | At level (5-day range low) |
| TSLA | 347.87 | Dec 10 close | Wait |

## Known limits

- Yahoo is an unofficial free feed. If it breaks, stock prices go stale and the page shows the old time rather than a wrong price. A paid feed can replace it later without page changes.
- Stock ATR uses hourly bars x2 as a stand-in for the 4h ATR crypto uses. It only decides when a stock shows "At level".
- No stock trade setups. Stocks are levels and read only, as the spec says.

## What Stavros does

Nothing for this phase. It goes out with the phase 2+3 push (the files are `supabase/migrations/20261211170000_launch_p4_market_levels.sql` and this CR).
