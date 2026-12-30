# SFP and other level ideas (2026-12-30)
Asked for by Stavros: "keep finding and testing new strategies ... a big one that is used by this trader is sfp". Research only, nothing live changed.
Scripts need the engine and data from `research/longs` (`bt.js`, `bts.js`, `lib.js`, `fam.js`, `fams.js`). 24 BloFin coins on 1h bars from 2023, 13 Coinbase coins from 2017. Fees, slippage; real funding from 2023 where stated. Market type is the live rule. Chosen on data before 2026, then 2026 opened.

**Attempts:** 6,336 SFP tests + 3,072 on other level ideas + about 130 follow-up checks. 2026 has been used as the check in earlier rounds too, so it is not perfectly fresh.

## SFP = a confirmed, untouched swing high is taken out, then price closes back below it (mirror for longs)
Swings on 4h, daily, 3-day and weekly charts, triggers on 1h, 4h and daily closes, with and without RSI/OBV divergence, market or limit entry, stop past the wick or 5%.
- **As a general rule it loses:** long -0.17R and short -0.09R on average over the whole grid. 3-day and weekly swings were the worst.
- Seven finalists (t 2.5+), all seven stayed positive in 2026.

### Pass: daily SFP short, BTC downtrend + high volatility (today's market)
Swing high = daily high above the 3 days before it and not passed in the 3 days after. Within 3 daily candles of being taken out, a daily close back below it. Short at the next open; stop 0.25 ATR past the highest wick; target 3R; out after 10 days. Swings expire after 120 days.
| | Trades | Avg |
|---|---|---|
| Before 2026 | 148 | +0.61R (t 3.0) |
| 2026 | 57 | +0.40R (t 1.6) |
| Two open at a time, funding in | 100 | +0.43R; worst drop 4.2R; worst streak 4 |
- All 24 exits positive in both periods. 2h late: +0.53R. Random shorts in the same market: about 0R before 2026, +0.27R in 2026.
- Weak spots: 2022 and 2024 flat; 2025 made most of the profit. If the daily candle closes at another hour the average drops to +0.12R to +0.54R before 2026 and -0.05R to +0.42R in 2026. **Expect less than the headline.**
- Differs from `fbo4h_short`: 63 of 205 trades overlap (same coin within 3 days). The other 142 made +0.70R.
- With BTC down + low volatility it is only +0.10R over 209.

### Longs
- In down + high volatility: **nothing passes** (best t 0.9).
- 4h SFP with OBV divergence, up + high volatility: +0.37R/361, 2026 +0.32R/74. All of it comes from BTC up 15%+ in 30 days (+0.67R/277, otherwise -0.18R/158). With two open at a time +0.28R/272, but a worst drop of 19R and 18 losses in a row. Not proposed.

## Other ideas (`lv.js`): previous day/week/month sweeps, equal lows, fair value gaps, order blocks, divergences, week/month VWAP
60 finalists, all long. 40 are in the BTC +15% market, where most pullback-type longs work, so they are largely one edge.

### Pass: monthly VWAP reclaim long, BTC up 15%+ in 30 days
4h close back above this calendar month's volume-weighted average price after 8+ closes below it. Stop 0.25 ATR under the low of the dip, target 3R, out after 10 days. Rewritten from scratch in `vw.js`, funding in.
| | Trades | Avg |
|---|---|---|
| Before 2026 | 265 | +0.43R (t 3.0) |
| 2026 | 45 | +1.20R (t 3.5) |
| Two open at a time | 120 | +0.38R (2026: +0.49R/10); worst drop 8.3R; worst streak 5 |
- Positive in both periods in all 14 variations, including a VWAP anchored mid-month or over a rolling 30 days. `pb1h_long` made +0.23R/190 at two open (2023-2026).

### Leads, not proposed
- Same rule in up + low volatility: +0.60R/408, 2026 +0.38R/116, two open +0.31R/167. But starting the VWAP mid-month cuts it to +0.05R before 2026.
- Mirrored short in down + high volatility: +0.27R/258 (t 1.7), two open +0.15R/101. Too weak.

## Live since 2026-12-30 (Standby)

Stavros approved both on 2026-12-30. Migration: `supabase/migrations/20261230170000_sfp_vwap_roster.sql`. Scanner: cron `mb_sfpvwap_scan`, 11 minutes past each hour.

- `sfp1d_short`: only in BTC downtrend + high volatility.
- `mvwap4h_long`: only when BTC is up more than 15% over 30 days.

The order desk always sends a 2R target, so both are registered and judged at 2R, entered by limit at the signal close (`live.js`, `livea.js`, `mk2.js`):

| | All | 2026 | Two open at a time |
|---|---|---|---|
| Daily SFP short | +0.48R / 214 | +0.60R / 59 | +0.26R / 111, worst drop 5.3R |
| Monthly VWAP long | +0.49R / 207 (since 2023) | +0.89R / 46 | +0.35R / 130, worst drop 4.8R |

Checked before going on: the database scanner gave the same SFP signals as the backtest since 12-12 (13 of 13), and the same VWAP signals (32 of 32) plus one extra on SEI.

Undo: `select cron.unschedule('mb_sfpvwap_scan'); update prop_strategies set status = 'off' where strategy_key in ('sfp1d_short', 'mvwap4h_long');`
