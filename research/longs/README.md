# Long strategy search (2026-12-23)

Question (Stavros): find a winning long for the current market (BTC downtrend, high volatility). His examples were pullback limits with 5% stops.

## Data and rules
- 1h bars. BloFin, 24 coins, 2023-01-12 to 2026-12-23 (`dl.js` to `data/`). Coinbase, 13 coins, 2017-10 to 2023-01 (`cb.js` to `old/`, run with `DD=old`). Data is not in git.
- Market type is the same rule as `mb_regime_state` (BTC daily, 20/50-day averages, 20-day volatility against its one-year median), known at the prior daily close.
- Limits fill only when price trades 0.05% through. The stop wins a bar that touches both. Fees: maker 0.02%, taker 0.06% plus 0.05% slippage. Funding is not included.
- t-stats group trades that filled on the same day.

## Down trend + high volatility: nothing passes
- Round 1: 152 entry ideas x 24 exits on 2023-2025, then BTC filters. Seven were frozen and run on 2026 (`hold.js`). Six lost. The halfway pullback made +0.12R over 57, but lost 0.21R a trade in Nov-Dec 2026, and lost 0.07R over 73 on 2018-2022 (`oldhold.js`). Rejected.
- Round 2: about 78,500 combinations, five that were positive in both 2017-2022 and 2023-2025 run on 2026 (`hold2.js`). All five lost. Results in one era barely predict the other (correlation 0.10).

## BTC up more than 15% in 30 days: the halfway pullback passes
Rule (`fib0.5_48_6_1h`, exit `5%|2R|120h`), checked on each 1h close:
1. High = highest high of the last 48 bars before or at now (the current bar is not the high). Low = lowest low of the 48 bars up to that high.
2. Swing (high - low) is at least 6 x the 14-bar average true range, and price has not yet traded down to the midpoint.
3. Buy limit at the midpoint, good for one bar, then recalculated. Stop 5% below entry. Target 10% above entry (2R). Close after 120 hours. One position per coin.

| Period | Trades | Avg |
|---|---|---|
| All, 2017-2026 | 559 | +0.231R (win 45%, t 3.0) |
| One open at a time | 219 | +0.235R |
| Two open at a time | 345 | +0.165R (2026: +0.05R over 17) |

- Positive in 7 of 10 calendar years. Lost in 2018 and 2019, flat in 2025 (-0.01R). Both halves positive.
- All 27 exits and all nine nearby swing settings are positive over the full history, so it is not one lucky setting.
- Random longs in the same market: +0.07R over 4,042.
- Real BloFin funding (2023-2026) costs about 0.03R a trade.
- BTC up only 10% to 15%: -0.31R over 264. The switch matters.
- Caveat: this market type was found in a 30-cell table (`turn.js`) after the main search, so there is no untouched holdout for it.

Status: see "Round 3" below.

## Round 3 (2026-12-23, "keep searching"): both directions
**Pullback long with real funding, limit resting 24h and placed one hour late, BTC up 15%+ (`fundtest.js`):** 2023-2026 +0.24R over 865; two open at a time +0.23R over 190 (2026: +0.46R over 27, 2025: -0.04R over 20). Clears +0.10R.

**4H failed-breakout short: passes in BTC downtrend + high volatility (`mkshort.js`, `scan.js`, `hs.js`, `s5.js`).**
Rule: within the last three 4h bars the coin traded 0.5 ATR(14) above the high of the 42 bars before them; the prior bar closed at or above that high; this bar closes below it. Short at the next open, stop 5%, target 3R, out after 240 hours.
- About 46,600 short combinations on 2017-2025. Seven finalists frozen, then run on 2026. Three held up (all versions of this failed breakout), four lost or broke even.
- Unseen 2026: +0.70R over 49 before funding; all 27 exits positive. All years: +0.43R over 239, two open at a time +0.34R over 132, 7 of 9 years positive (2023 -0.04R, 2024 -0.25R). Random shorts, same exit: +0.08R. t about 2.5 to 2.8.
- Funding is included from 2023. Not in chop or low volatility: chop/low -0.16R, up/high -0.12R.
- Seven finalists shared one 2026 holdout, and trades bunch on the same days (49 trades on 20 days), so the 2026 figure is weaker than its size suggests.

**Failed:** funding extremes and strongest-against-weakest coins (`xs.js`, 258 tests). Gold and silver (`stk.js`, 2,754 tests with stocks and indexes): nothing. Stock dip buys and breakouts about +0.05R to +0.10R, close to simply owning them. Weak lead: buying a 2-day RSI under 20 in index futures and IWM, +0.08R / +0.12R / +0.12R across 2010-18, 2019-23, 2024-26.

Status: applied 2026-12-23 after Stavros approved it (`supabase/migrations/20261223170000_long_search_roster.sql`): the long on standby, the short on paper and never sent. The live scanner matched the backtest on all 24 pullback setups. The gate bar has since moved from +0.35R to +0.10R (CR-177), which the long needs to switch on.

## Round 4 (2026-12-23): the other five market types, both sides
About 48,000 combinations (`cover.sh`, `covm.js`), up to three finalists per market and side (17 in all) frozen on 2017-2025, then run on 2026 (`covh.sh`). Full history of the survivors, with funding from 2023: `final.js`.
- **No new strategy.** Nothing passed for sideways + low volatility or up + low volatility. No short was even a finalist in sideways markets or up + high volatility.
- **Up + high volatility, pullback longs:** all three finalists positive on 2026, but only when BTC is also up 15%+ over 30 days (4h, 38% retrace: +0.25R over 250, positive in all 9 years with trades, t 5.0). Below 15% it is +0.04R over 175. Same edge as `pb1h_long`, and support for its 15% switch from a rule not used to choose it.
- **Down + low volatility, breakdown shorts:** 42- and 90-candle breakdowns made +0.20R over 947 and +0.23R over 712, +0.10R and +0.18R on 2026. Same idea as `h60s2bo`, already on standby for this market.
- **Lead, sideways + high volatility:** the halfway pullback with a 3R target and 10-day hold, +0.47R over 176, but only +0.12R over 23 on 2026, under the 30-trade minimum. `pb1h_long` logs the same entries in every market, so it is being tracked already.

## Round 5 (2026-12-23): open interest, long/short positioning, liquidations
**Nothing new passes, and no data purchase is recommended.**

Sources checked:
| Source | Open interest | Liquidations | Cost |
|---|---|---|---|
| Binance public archive (`dloi.js`, `dlliq.js`) | 5-minute, all 24 coins; BTC from Sep 2020, most others from Dec 2021, newer coins from listing (HYPE May 2025). Also long/short ratios and taker buy/sell ratio | Coin-margined only, Jun 2023 to Oct 2024, 11 of our coins used | Free, no account |
| Coinalyze API | Daily kept for good; intraday only the last 1,500-2,000 points | Same | Free, needs an account (not opened, not tested) |
| CoinGlass API | Daily all-time on every plan; 4h back 180 days on Hobbyist and Startup, 1h back 180 days on Startup and 360 on Standard | Same | $29 / $79 / $299 a month when paid yearly |
| Tardis.dev | Tick history | Yes, exchange coverage not confirmed | Solo about $700 a month (third-party pages, not confirmed on their site) |

Open interest and positioning (`oit.js`, `oia.js`): 66 events (falling or rising OI with a price drop or rally, OI build-up in a flat market, crowd and top-trader long/short extremes, taker extremes), long and short, three exits, in down/high and in all markets = 792 tests on Sep 2020 to Dec 2025. Bar: 60+ trades, +0.10R, t 2.5, positive before and after Jan 2023. **None passed**, so 2026 was not opened. No down/high result was above t 1.2. Results include fees and slippage, not funding.

Real liquidation orders (`liq.js`, 96 result rows with price-only controls): buying or shorting after a liquidation spike did no better than acting on the same-size price move alone. Longs after long liquidations in down/high: +0.53R over 64 (t 1.7) against +0.30R over 118 for price alone, too few to separate. The sample is 16 months.

Lead (`oif.js`, 7 readings on each of the two chosen strategies, found after looking): both do worse when the coin's open interest rose sharply over the last 3 days (top third of its 90-day range).
| | OI rose sharply | Otherwise | Difference, 95% range |
|---|---|---|---|
| `pb1h_long` | +0.12R over 313 | +0.33R over 460 | 0.21R (-0.02 to +0.42) |
| `fbo4h_short` | +0.13R over 89 | +0.76R over 97 | 0.63R (+0.12 to +1.14) |

`pb1h_long` reversed in 2026 (+0.47R against +0.32R). Not a rule yet: re-check on new trades. The Binance archive can fill in the readings later, so nothing needs logging now.
