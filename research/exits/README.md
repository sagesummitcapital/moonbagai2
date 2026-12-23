# Moving the stop to breakeven (2026-12-23)
**Question:** does moving the stop to entry once a trade is +0.5R up beat leaving it alone? From the 12/22 R review, idea 1.
**Answer: no.** Test only; nothing live was changed.

## Method
- The recorded trades of every strategy with a history (`lab_rt_signals`, plus `pb1h_long` and `fbo4h_short` from `research/longs`), and `monday_breakout` rebuilt from its live rule. 18,425 trades, Jan 2023 to Dec 2026. Same entries, only the exit changes.
- Replayed on 1-hour candles with lab fees and slippage, no funding. With the stop left alone, the replay lands within 0.1R of the recorded result on 97% to 100% of trades for the lab strategies, 91% for `pb1h_long` and `fbo4h_short`.
- An hourly candle hides whether +0.5R or the entry price came first, so each result is a range: worst order to best order.
- The idea came from Nov-Dec 2026 trades, so 2023-2025 is unseen data for it. 2026 is shown separately.
- "Own market" = the market types where the strategy qualifies to trade.
- Not modelled: a stopped trade frees the slot for another entry. Many strategies hold the same coins on the same days; t-stats group by day.

## Result, own market, all strategies together
| Exit | 2023-2025 (5,019 trades) | 2026 (1,827 trades) |
|---|---|---|
| Stop left alone | +0.24R | +0.31R |
| Breakeven at +0.5R | 0.10R to 0.20R worse | 0.15R to 0.21R worse |
| Breakeven at +1R | 0.04R to 0.07R worse | 0.08R to 0.09R worse |
| Breakeven at +1.5R | 0.01R to 0.03R worse | 0.03R worse |
| Take profit at 1R | 0.13R worse | 0.17R worse |

At +0.5R it rescues about 1,500 of 3,367 stopped trades, but cuts 1,025 to 1,317 of 2,470 winners. A rescue is worth about 1R, a lost winner about 2R.

Per strategy: `by_strategy.txt`; by period with t-stats: `by_period.txt`; gold: `beg.js`.

## Why the review looked good
It counted losers that would have been saved, not winners that fell back to entry before the target. Redone on 15-minute candles for sent setups closed 11/23 to 12/22 (47 here, 45 in the review): stop alone +15.0R, breakeven at +0.5R +0.1R. It saved 9 losers and cut 11 of 20 winners.

## Not tested
`btc_div_fade` (no long 15-minute history for its coins) and `my_plans` (his own trades).

## Exceptions checked
- `gold_1d` (GLD daily, 140 trades, 2010-2026): alone +0.13R, breakeven at +0.5R +0.12R to +0.15R. No real difference.
- Daily breakouts on BTC, ETH and others: a few come out ahead at +0.5R, on 4 to 43 trades each. Too few to act on.
- `rf1h_pump` in its own market (49 trades): alone +0.34R, breakeven at +0.5R -0.03R to +0.32R, at +1R +0.25R to +0.41R. Not settled at +1R, small sample.
