# R improvement ideas (daily review ledger)

**Rules for judging an idea (every review reads this first):**
- An exit change (breakeven, trailing stop, partial or early take-profit) must count BOTH the losers it saves AND the winners it cuts short. Never estimate it from each trade's peak (mfe_r) alone: that misses winners that fell back to entry before reaching the target. Replay the candles bar by bar, or call the idea **untested** until a full replay backs it.
- Any idea built from summary columns rather than a replay is "untested", not "proposed".

- 2026-12-22 · Breakeven stop at +0.5R or take 1R when reached. Status: **rejected, see research/exits/README.md** (full replay of 18,425 trades: breakeven at +0.5R costs 0.10R to 0.21R per trade; on the 47 sent setups, +15.0R with the stop alone vs +0.1R). The review's +17.1R → +23.4R used mfe_r only and missed the winners it would cut.
- 2026-12-22 · Side breaker: pause a side 24h after 3 same-side sent stops within 48h. Evidence: 12/16 13 shorts sent, 11/11 graded -1R. Status: proposed.
- 2026-12-22 · Watch fb4h_long (paper long): +9.75R / 11, one episode. Status: watch.
- 2026-12-22 · Watch rating: 10 rated desk trades all -1R (58-79). Status: watch until 30+ graded.
