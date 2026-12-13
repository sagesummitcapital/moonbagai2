# CR 2026-12-13: External review fixes + Supabase Disk IO

## 1. Disk IO warning (APPLIED to the live database)

Cause, from `pg_stat_statements` (since 2026-10-16):

| Job | Schedule | WAL written | Why |
|---|---|---|---|
| `lev_candle_sync()` | every 5 min | 65.6 GB (~3.9 MB a run) | re-downloaded 100/100/300 bars per coin and rewrote every row even when unchanged: 165M updates on a 282k-row table |
| `liq_refresh()` | hourly | 9.9 GB (~7.5 MB a run) | rebuilt and rewrote 30 days of liquidity snapshots every hour |
| everything else | | < 5 GB each | |

Fix (`supabase/migrations/20261213140000_disk_io_diet.sql`, same output, far fewer writes):
- Candle sync pulls only the last few bars when the feed is fresh (30 × 15m, 10 × 1h, 4 × 4h), and skips rows whose OHLCV did not change. Small pause between requests (BloFin returned 429s without it). Measured: ~55 KB of WAL per run instead of ~3.9 MB (about 70× less).
- Liquidity map still replays 30 days for its state but only writes the last 6 hours. Measured: ~0.25 MB per run instead of ~7.5 MB (about 30× less).
- OI history upsert skips unchanged rows.
- New daily cron `cron_history_trim` keeps 7 days of `cron.job_run_details` (33k rows since October).

No compute upgrade needed. Advisors only show minor INFO items (unindexed FKs on small tables).

## 2. Review findings, checked against the code

| # | Claim | Verified? | Done |
|---|---|---|---|
| 1 | Paper strategies auto-promote with zero forward trades | **True** (`mb_ps_tune`: `not (n >= 20 and ucb < 0)` is true at n = 0) | Applied (automatic, evidence-gated) |
| 2 | Public "Live" doesn't mean validated | **True**; also two public summaries say "Validated on four years of data" with ~11 days forward | Same migration |
| 3 | 15% combined open risk in `exec.ts` | True in code, but `v_exec_queue` already caps BloFin at 2 positions, and `auto_execute` is **off** | Code done (see below) |
| 4 | Run keys overwrite history; caller sets variant count and OOS cutoff; missing baseline skips the check | **All true** (`lab_rt_run`, `lab_gate`) | Same migration |
| 6 | No test suite; `v_exec_queue` not in migrations | **True**; also `exec_orders`, `v_exec_cancel`, `mb_exec_context`, `prop_strategies`, `prop_signals`, `blofin_*` are missing from the repo | Tests added; exec objects now in a migration |

Extra bug found: `exec_orders.status` check did not allow `cancelled` / `closed_out`, which the bridge writes, so stale live limits were retried every run. Fixed in the same migration.

### Code (needs push)
- `lib/moonbag/portfolio-risk.ts` (new, pure): limits from `risk_config` under hard ceilings a config typo can't raise: ≤ 6% combined open risk, ≤ 3 trades, ≤ 2 on one side, ≤ 2% per trade, drawdown halt at `drawdown_stop_pct` below the 30-day equity peak, bracket sanity check (stop/target on the right side, target ≥ 1R). Per-trade risk is still yours (`BLOFIN_RISK_PCT`, default 1%).
- `lib/moonbag/exec.ts` uses it. With today's settings nothing gets stricter except the new same-side cap and drawdown halt.
- `tests/portfolio-risk.test.ts` (17 tests) + `npm test`. `supabase/tests/promotion_test.sql` (promotion + ledger, all pass in a rolled-back dry run).
- `lib/member/mask.ts` + `app/components/StrategyRow.tsx`: green "Validated" pill only when a strategy has the 4-year re-test pass **and** 30+ days / 20+ forward trades / positive after costs. Nothing says "unproven".

### Migration APPLIED 2026-12-13 ~14:10Z: `20261213150000_promotion_gate_and_ledger.sql`
Stavros: "i dont want to have to manually approve - use best judgement". So nothing waits for a click:
- Paper → live is automatic, but only on full forward evidence (`promotion_rules`: 30+ days, 20+ forward trades, +0.05R avg after costs, ≤ 10R drawdown, 4-year re-test pass). Zero forward trades can never pass.
- Demotions and retirements stay automatic.
- `prop_strategies.validation` (research / backtest_pass / validated / failed) kept apart from `status` (live / paper / off).
- Real money: `v_exec_queue` only lists strategies with `exec_approved`, which `mb_ps_tune` keeps equal to live AND validated. A live strategy without forward evidence still sends its calls but never trades real money. The master switch is still `risk_config.auto_execute` (currently off).
- Experiment ledger: run keys can't be reused (use `:v2` or `tmp:` for scratch), signals/trials can't be deleted or have rules edited, every verdict appended to `lab_rt_verdicts`, variant count = the family's real trial count, OOS cutoff fixed per family (`lab_oos_registry`), missing baseline fails the gate.
- Public copy: "Validated on four years of data." → "Re-tested on four years of data." for the two 4H breakouts until they earn the badge.
- State after applying: nothing changed status. h30s2bo / h60s2bo = live + backtest_pass (about 11 days forward; earliest they can validate is early January). No strategy is eligible for real money yet.

## 3. Push
GitHub Desktop → commit "review fixes + disk io" → push. Files: `lib/moonbag/exec.ts`, `lib/moonbag/portfolio-risk.ts`, `lib/member/mask.ts`, `app/components/StrategyRow.tsx`, `tests/`, `supabase/tests/`, `package.json`, `tsconfig.json`, the two new migrations, this doc.

## 4. Proposed plan for the later items (not built)
1. **Full schema in git.** ~200 migrations applied to the live DB are not in the repo. One command on your PC captures it: `npx supabase db dump --db-url "<connection string from Supabase → Settings → Database>" -f supabase/schema_full.sql`.
2. **Longer history.** BloFin has nothing before 2023. Pull 2020–2022 daily and 4H from Binance/Bybit public klines for the majors (COVID crash, 2021 bull, Luna, FTX), plus funding history; tag delisted coins to reduce survivorship bias.
3. **Overnight research run.** A nightly job (lab only, no execution rights) that registers hypotheses through `lab_rt_run` with hypothesis/rationale, runs sim + random baseline + gate, and never promotes. Skeptic/statistician checks are the gate's job, enforced in SQL.
4. **Morning report.** One page from `lab_rt_verdicts` + `prop_strategies.validation`: tested, failed (with reasons), entered paper, ready for your OK.
5. **Deterioration monitor.** Rolling 20-trade expectancy, losing streaks and forward-vs-backtest gap per strategy; flags into the report, demotion rules unchanged.
