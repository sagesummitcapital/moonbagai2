# CR-149 — Regime gate: keep regime-dependent strategies on standby (BUILT and live, 2026-12-14)

Source: Stavros via Grok, journal #1625 ("If it depends on market conditions we should keep that until those conditions occur and we can take advantage"), and the side-by-side he asked for in #1623.

## What the data says (4-year re-test, realistic fills, net R)

Regime tags already on every re-test trade (`lab_rt_signals.regime_trend` up/down/chop, `regime_vol` high/low) do **not** explain the big recent numbers. A simpler tag does: **BTC's 30-day return** on the day before the fill, split by trade side.

| Strategy · side | Regime | Trades | Avg R | Win % | Every year positive? |
|---|---|---|---|---|---|
| Limit ladder (ladder_4h) · longs | BTC 30d > +15% | 185 | +0.72 | 58% | yes: 2023 +0.93, 2024 +0.48, 2025 +0.38, 2026 +0.83 (only 3–4 coins) |
| Wide-stop 4H breakout (h30s3bo) · longs | BTC 30d > +15% | 262 | +0.34 | 49% | yes: +0.07, +0.20, +0.43, +0.77 |
| Limit ladder · shorts | BTC 30d < −15% (now) | 344 | +0.15 | 40% | no: −0.12 before Sep 2026; the recent +1.3R is one sell-off |
| Limit ladder · longs | BTC 30d −15..−5% | 28 | −0.92 | 4% | — avoid |
| Trend pullback 4H · any | every bucket | — | ≤ +0.11 | — | no regime clears the bar |
| Daily breakouts (d10/d30/d55/donchian) | trend up | 31–41 each | +0.20..+0.47 | 46–55% | d55 up +0.47/31 is the only one ≥ +0.35R; small samples |

Current regime (2026-12-14): BTC is roughly −20% over 30 days, so neither proven gate (ladder longs / wide-stop longs in a strong uptrend) is active now. The ladder's current run is shorts in a sell-off, which did not hold up in earlier sell-offs.

## Proposal

1. **New status `standby`** for strategies that fail overall but pass inside a named regime. Still scanned and graded like paper.
2. **Regime table** `strategy_regimes(strategy_key, side, regime_key, n, avg_r, win_pct, max_dd_r, years_positive, verdict)` filled from the 4-year re-test. Regime keys to start: `btc30d_gt_15`, `btc30d_lt_-15`, `trend_up/down/chop`, `vol_high/low`.
3. **Gate rule (CR-136 bar):** in-regime 29+ trades, +0.35R or better, positive in at least 3 of 4 years, out-of-sample half positive. Passing today: ladder_4h longs and (just under: +0.34R) h30s3bo longs in BTC 30d > +15%; d55s2bo in an uptrend (31 trades, needs the year check).
4. **Auto-switch:** a daily job checks the live regime; when a gated regime turns on, that strategy+side becomes A+-eligible live; when it turns off, back to standby. A FOR GROK note on every switch.
5. **Per-regime numbers on the desk** (Strategy lab page) so the gate is visible.
6. Prop rules, sizing and orders unchanged; Stavros still decides size.

Approved by Stavros 2026-12-14 ("yes mark them as standby on the app"). Built in `supabase/migrations/20261214040000_regime_gate_standby.sql`.

## His "15% either direction" idea (tested 2026-12-14)

Stavros: "i think its a 15% move up or down, doesnt have to be a certain direction." Tested as `btc_big15` (|BTC 30d| > 15%):

| Strategy · side | Trades | Avg R | Up moves | Down moves | Verdict |
|---|---|---|---|---|---|
| Limit ladder · longs | 188 | +0.71 | 185 trades +0.72R | 3 trades −0.01R | fails: it is the up-move result under another name |
| Limit ladder · shorts | 516 | −0.11 | | | fails |
| Wide-stop 4H breakout · longs | 265 | +0.34 | | | just under the bar |
| Wide-stop 4H breakout · shorts | 160 | −0.23 | | | fails |

So a big move either way is not enough on its own: the edge comes from big UP moves, and in big down moves the ladder almost never fires a long. The gate rule therefore requires an "either way" regime to have 10+ trades and a positive average in BOTH directions before it can pass. What passes today: **ladder_4h longs when BTC is up more than 15% over 30 days** (185 trades, +0.72R, 4 of 4 years positive).

## What was built

- Status `standby` (prop_strategies). Standby = still scanned and graded, never sent, never auto-promoted or retired by mb_ps_tune. Set on: ladder_4h, h30s3bo, d10s2bo, d20s3bo, d30s2bo, d55s2bo, donchian_1d. trend_pullback_4h stays off (no regime passes).
- `strategy_regimes` table, rebuilt daily from the 4-year re-test: regimes btc_up15, btc_down15, btc_big15, btc_quiet15, per strategy and side.
- `mb_regime_gate()` daily at 00:20 UTC (5:20 PM Phoenix): a standby strategy goes live for the passing sides only (`gate_sides`), and back to standby when the regime ends. FOR GROK — REGIME GATE ON / OFF note on every switch.
- Side limit (`mb_gate_side_ok`) on every send path: mb_ps_run, mb_ladder_release, mb_limit_desk, mb_trade_watch, v_setups_ranked, mb_hourly_setups. Ladder alerts now quote the in-regime record instead of the old hard-coded build-window line.
- App: "Standby" shows on the Setups page, the home-page strategy map and lab counts, the Prop simulator list and desk badges.
- At build time BTC was −30% over 30 days, so nothing switched on.
