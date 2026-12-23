# Range read: support, resistance, which side first, next level (2026-12-23)

Question (Stavros): find the range from support and resistance, predict up or down inside it, and name the next level if it breaks.

## Data and rules
- 1h bars, 24 coins. Coinbase 2017-10 to Jan 2023 (13 coins), BloFin after that. Copied from the long search; `tail.js` adds the newest bars. Data is not in git (`data/`, `old/`, `fund/`).
- Three range definitions, all known at the 4h close: `d5` = 5-day high/low (the desk's fallback range), `formed` = 3-day range at most 1.5 daily ATR wide with two touches a side (close to `mb_range_formed`), `sr` = nearest 4h swing clusters with two or more touches.
- Next level = nearest engine level (`mb_levels` set), 180-day daily swing or 4h cluster at least 0.5 ATR past the edge.
- Chance = what the distances alone give: at 40% of the way up, the top comes first 40% of the time. Second control: the same distances from random moments in the same market type.
- t-stats group by week (odds) or by entry day (trades).

## Odds (`ev.js`, `odds.js`; about 170 rows)
**Direction inside the range is no better than chance.** Top first, all coins: d5 48.5% against 49.0% chance (43,497 spots), formed 47.0 against 48.1 (6,925), sr 48.8 against 49.7 (32,894). Down + high volatility, d5: 43.9 against 45.6 (8,814, t -0.8). Position in the range is the forecast; support and resistance add nothing to it.

**Next level after a break is also close to chance.** Next level before mid-range, d5: up 76.8 against 77.2 (5,696), down 77.4 against 75.9 (5,060). The broken level is retested before the next level about 64% of the time, also what distance gives. Small lean: strong breakdown bars (body over 1.5 ATR, sr) 76.5 against 72.5 (1,070, t 2.7).

A model using trend, volatility, 30-day BTC return, momentum, last edge touched and range width, fit to 2024, did not reliably beat distance on 2025 and 2026 (`model.js`).

## Trades (`tr.js`, `pick.js`, `hold.js`, `slot.js`, `rnd.js`)
Fees, slippage and funding (from 2023) included. 270 variants, 2,955 tests with enough trades before 2026: fade the edge, trade the break, trade the retest, trade the failed break. 17 passed (+0.10R, t 2.5, positive in 2017-22 and 2023-25). One per family and market was frozen, plus the all-market version of the retest short and its near miss for down + high volatility, then 2026 was opened.
- Fading range edges loses on average in every range type, long and short, before 2026.
- **Retest short passes in up + low volatility:** 4h close at least 0.1 ATR below `sr` support, sell limit at the broken level for 48h, stop 1.5 ATR, target 3R, out after 240h. Before 2026 +0.29R over 1,319; unseen 2026 +0.38R over 327; two at a time +0.14R over about 388, then +0.34R over about 67. Random shorts, same exit: +0.11R, then +0.17R. Lost in 2019 and 2021. Nothing on BTC alone (+0.03R over 99).
- **Same rule in down + high volatility:** +0.23R over 871 before 2026 (missed the bar, t 2.3), +0.15R over 313 on 2026, no better than random shorts that year (+0.18R). Loses on BTC (-0.13R over 79).
- Failed or unproven on 2026: 5-day-high retest long -0.07R over 650; support fade long in up + high volatility +0.07R over 239; 5-day-low breakdown short in down + low volatility +0.24R over 115 (t 0.6, on 25 days, same idea as `h60s2bo`).

Status: research only. No database, strategy or site change. `read.js` prints the current read.
