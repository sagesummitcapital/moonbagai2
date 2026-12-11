-- Public-safe strategy descriptions (Stavros 2026-12-11: "summary name and a more detailed view ... but we shouldnt give away ALL secrets").
-- One row per strategy the member site can show. NO parameters, lookbacks, multipliers or thresholds in any text column.
-- strategy_key = prop_strategies.strategy_key for the signal engine; for the level stream it is a lvl_* key and
-- match_label holds the label pub_setup_rows() returns, so either can be looked up with pub_strategy_public(text).
create table if not exists public.strategy_public (
  strategy_key text primary key,
  match_label  text unique,                 -- label used by pub_setup_rows()/pub_scorecard() today, if different from the key
  public_name  text not null,               -- short summary name, e.g. "Trend breakout · 4H"
  summary      text not null,               -- one line, what it does
  detail       text not null,               -- the "more detail" view: idea, why it can work, when it is off. No numbers.
  family       text not null,               -- breakout | pullback | level_limit | mean_reversion | relative_value | session | other
  timeframe    text not null,               -- 15m | 1h | 4h | 1d
  markets      text not null,               -- plain words, e.g. "BTC, ETH, SOL" or "Major alts"
  direction    text not null default 'both',-- long | short | both
  typical_hold text,                        -- plain words, e.g. "1 to 5 days"
  show         boolean not null default true,
  updated_at   timestamptz not null default now()
);
alter table public.strategy_public enable row level security;
revoke all on public.strategy_public from anon, authenticated;

insert into public.strategy_public (strategy_key, match_label, public_name, summary, detail, family, timeframe, markets, direction, typical_hold) values
('ladder_4h', 'Limit ladder at 4H swing levels with the trend', 'Trend level limits · 4H',
 'Resting limit orders at recent 4H swing levels, only in the direction of the bigger trend.',
 'Price often returns to the last swing high or low before the trend resumes. This strategy waits there with a resting limit instead of chasing, so entries come at better prices with a defined stop. It only trades with the larger trend and stands aside when price runs away before filling.',
 'level_limit', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 5 days'),
('h30s3bo', '4H breakout with the daily trend (wide stop)', 'Trend breakout · 4H (wide)',
 '4H breakouts taken only when the daily trend agrees, with room to breathe.',
 'When price closes beyond a recent 4H range in the same direction as the daily trend, moves tend to extend. This version uses a wider stop to survive the first retest, and gives up when the move stalls.',
 'breakout', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 4 days'),
('h30s2bo', '4H 30-candle breakout, daily trend filter, stop 2.0 ATR', 'Trend breakout · 4H',
 '4H breakouts taken only when the daily trend agrees.',
 'Same idea as the wide version with a tighter stop: more trades stopped early, larger wins when the breakout runs. Kept in testing to compare against the wide version.',
 'breakout', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 4 days'),
('h60s2bo', '4H 60-candle breakout, daily trend filter, stop 2.0 ATR', 'Trend breakout · 4H (slow)',
 'Breakouts of longer 4H ranges, with the daily trend.',
 'Waits for price to clear a longer stretch of 4H history before joining the trend. Fewer, later signals than the faster 4H breakout.',
 'breakout', '4h', 'BTC, ETH, SOL and major alts', 'both', '2 to 6 days'),
('breakout_4h', '4H 20-bar breakout with the trend', 'Trend breakout · 4H (early)',
 'Early 4H breakouts with the trend. Retired.',
 'Joined short-term 4H breakouts in the direction of the trend. Too many false breaks; retired by the engine after testing.',
 'breakout', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 3 days'),
('donchian_1d', 'Daily 20-day breakout with the trend (BTC/ETH/SOL)', 'Daily trend breakout · core',
 'Classic daily breakout in the direction of the trend on the majors.',
 'A daily close beyond a multi-week range, while the medium-term trend points the same way, is one of the most studied trend signals in any market. Positions are held for days to weeks and exit on a target, a stop or time.',
 'breakout', '1d', 'BTC, ETH, SOL', 'both', '1 to 3 weeks'),
('d10s2bo', 'Daily 10-day breakout, stop 2.0 ATR', 'Daily trend breakout · fast',
 'Faster daily breakout with the trend on the majors.',
 'Reacts to shorter daily ranges than the core version, so it enters earlier and more often.',
 'breakout', '1d', 'BTC, ETH, SOL', 'both', '1 to 3 weeks'),
('d20s1bo', 'Daily 20-day breakout, stop 1.0 ATR', 'Daily trend breakout · tight',
 'Daily breakout with the trend and a tight stop.',
 'Same entry as the core daily breakout with a tighter stop: lower win rate, smaller losses.',
 'breakout', '1d', 'BTC, ETH, SOL', 'both', '1 to 3 weeks'),
('d20s3bo', 'Daily 20-day breakout, stop 3.0 ATR', 'Daily trend breakout · wide',
 'Daily breakout with the trend and a wide stop.',
 'Same entry as the core daily breakout with a wide stop: fewer stop-outs on noise, smaller position for the same risk.',
 'breakout', '1d', 'BTC, ETH, SOL', 'both', '1 to 3 weeks'),
('d30s2bo', 'Daily 30-day breakout, stop 2.0 ATR', 'Daily trend breakout · medium',
 'Daily breakout of a longer range, with the trend.',
 'Waits for a longer daily range to break before entering, trading less often than the core version.',
 'breakout', '1d', 'BTC, ETH, SOL', 'both', '1 to 3 weeks'),
('d55s2bo', 'Daily 55-day breakout, stop 2.0 ATR', 'Daily trend breakout · slow',
 'Long-range daily breakout, the classic turtle-style signal.',
 'Only fires when price clears a long daily range: rare, late, and aimed at the big trending moves.',
 'breakout', '1d', 'BTC, ETH, SOL', 'both', '2 to 4 weeks'),
('gold_1d', 'Gold daily 20-day breakout with the trend', 'Gold trend breakout · daily',
 'Daily trend breakout applied to gold.',
 'The same daily trend-breakout idea run on gold, a market with different drivers from crypto, to spread risk across assets.',
 'breakout', '1d', 'Gold', 'both', '1 to 3 weeks'),
('monday_breakout', 'Monday range breakout (BTC/ETH)', 'Monday range breakout',
 'Trades the break of Monday''s range later in the week.',
 'Monday often sets the week''s early range. A clean break of it later in the week, in line with the trend, tends to lead the next move.',
 'session', '1h', 'BTC, ETH', 'both', '1 to 3 days'),
('monday_dev', 'Monday range sweep', 'Monday range sweep',
 'Fades false breaks of Monday''s range. Retired.',
 'Looked for price to poke outside Monday''s range and snap back. Did not hold up in testing.',
 'mean_reversion', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 2 days'),
('pd_dev', 'Prior-day range sweep', 'Prior-day sweep',
 'Fades false breaks of yesterday''s range. Retired.',
 'Traded the snap-back after price ran yesterday''s high or low. Lost money across thousands of tests and was retired.',
 'mean_reversion', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 2 days'),
('pd_trend_core', 'Prior-day sweep with the trend (BTC/ETH/SOL)', 'Prior-day sweep · with trend',
 'Prior-day sweep taken only with the trend. Retired.',
 'The prior-day sweep, restricted to the trend direction on the majors. Positive in history, negative going forward, so it was retired.',
 'mean_reversion', '4h', 'BTC, ETH, SOL', 'both', '1 to 2 days'),
('trend_pullback_4h', '4H trend pullback', 'Trend pullback · 4H',
 'Buys dips in uptrends and sells rallies in downtrends. Retired.',
 'Waited for a strong 4H trend to pull back to its average and resume. Forward results did not match history, so it was retired.',
 'pullback', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 3 days'),
('rounded_retest_long', 'Rounded retest long', 'Swing retest · long',
 'Buys the first retest of a strong swing low. Retired.',
 'Bought the first return to a swing low that had launched a strong rally. Did not hold up and was retired.',
 'pullback', '4h', 'BTC, ETH, SOL', 'long', '1 to 4 days'),
('btc_div_fade', 'BTC divergence fade (lab)', 'BTC divergence fade',
 'Fades alts that move against BTC around the US open. In testing.',
 'When an alt moves hard against BTC on heavy volume in a short window, it often snaps back toward BTC. Still collecting a sample.',
 'relative_value', '15m', 'Major alts', 'both', 'Hours'),
('btc_div_momo', 'BTC divergence momentum (lab control)', 'BTC divergence momentum',
 'Control test for the divergence fade. Retired.',
 'Traded the same alt-vs-BTC moves in the other direction, to check the fade is real. Lost, as expected.',
 'relative_value', '15m', 'Major alts', 'both', 'Hours'),
('donchian_1d_alts', 'Daily 20-day breakout — alts (lab)', 'Daily trend breakout · alts',
 'Daily trend breakout on altcoins. Retired.',
 'The daily trend breakout run on a wide set of altcoins. Did not work outside the majors.',
 'breakout', '1d', 'Altcoins', 'both', '1 to 3 weeks'),
('ladder_alt_longs', 'Limit ladder — alt longs (lab)', 'Trend level limits · alt longs',
 'Level-limit longs on altcoins. Retired.',
 'The level-limit idea applied to buying alts at swing lows. Lost heavily and was retired.',
 'level_limit', '4h', 'Altcoins', 'long', '1 to 5 days'),
('dd20_range', 'Daily range deviation — 20-day range', 'Range fade · daily', 'Fades false breaks of a daily range. Retired.',
 'Bought or sold the return inside a multi-week daily range after a false break. Retired after testing.', 'mean_reversion', '1d', 'BTC, ETH, SOL', 'both', 'Days'),
('dd30_range', 'Daily range deviation — 30-day range', 'Range fade · daily (longer)', 'Fades false breaks of a longer daily range. Retired.',
 'Same as the daily range fade on a longer range. Retired after testing.', 'mean_reversion', '1d', 'BTC, ETH, SOL', 'both', 'Days'),
('dd45_range', 'Daily range deviation — 45-day range', 'Range fade · daily (longest)', 'Fades false breaks of a long daily range. Retired.',
 'Same as the daily range fade on the longest range. Retired after testing.', 'mean_reversion', '1d', 'BTC, ETH, SOL', 'both', 'Days'),
('dev20_range', 'Range deviation — 20-day range', 'Range fade · 4H', 'Fades false breaks of a range on the 4H. Retired.',
 'Faded 4H spikes outside a multi-week range. Retired after testing.', 'mean_reversion', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 3 days'),
('dev30_range', 'Range deviation — 30-day range', 'Range fade · 4H (longer)', 'Fades false breaks of a longer range on the 4H. Retired.',
 'Same as the 4H range fade on a longer range. Retired after testing.', 'mean_reversion', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 3 days'),
('dev45_range', 'Range deviation — 45-day range', 'Range fade · 4H (longest)', 'Fades false breaks of a long range on the 4H. Retired.',
 'Same as the 4H range fade on the longest range. Retired after testing.', 'mean_reversion', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 3 days'),
('rt20_range', 'Range deviation + retest — 20-day range', 'Range fade + retest · 4H', 'Range fade that waits for a retest. Retired.',
 'Waited for a retest after a false range break before fading it. Retired after testing.', 'mean_reversion', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 3 days'),
('rt30_range', 'Range deviation + retest — 30-day range', 'Range fade + retest · 4H (longer)', 'Range fade with retest on a longer range. Retired.',
 'Same as the range fade with retest on a longer range. Retired after testing.', 'mean_reversion', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 3 days'),
('rt45_range', 'Range deviation + retest — 45-day range', 'Range fade + retest · 4H (longest)', 'Range fade with retest on a long range. Retired.',
 'Same as the range fade with retest on the longest range. Retired after testing.', 'mean_reversion', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 3 days'),
-- level stream (limit_orders, labels as pub_setup_rows returns them)
('lvl_swing_4h', '4H swing level limit', 'Swing level limits · 4H',
 'Limit orders resting at the most recent 4H swing highs and lows.',
 'Places limits where price last turned on the 4H chart, expecting a reaction on the retest. Graded on every setup, including the ones that ran away before filling.',
 'level_limit', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 5 days'),
('lvl_sweep_plan', 'Sweep plan limit', 'Sweep plan limits',
 'Limits placed beyond key levels to catch liquidity sweeps.',
 'Sits just past levels where stops cluster, to buy or sell the flush that often reverses. Levels come from the daily plan.',
 'level_limit', '1h', 'BTC, ETH, SOL', 'both', 'Hours to days'),
('lvl_fib', 'Fib 0.75 retrace limit', 'Deep retrace limits',
 'Limits at a deep retracement of the last swing.',
 'Waits for a deep pullback into the last swing before joining the move again, so the stop sits close to where the idea is wrong.',
 'level_limit', '4h', 'BTC, ETH, SOL and major alts', 'both', '1 to 5 days'),
('lvl_prior_day', 'Prior day high/low limit', 'Prior-day level limits',
 'Limits at yesterday''s high and low.',
 'Yesterday''s high and low are watched by many traders. This places limits there for the first test of the level.',
 'level_limit', '1h', 'BTC, ETH, SOL', 'both', 'Hours to days'),
('lvl_weekly_map', 'Weekly map limit', 'Weekly map limits',
 'Limits at the key levels on the weekly map.',
 'Uses the higher-timeframe levels from the weekly map for fewer, larger setups.',
 'level_limit', '1d', 'BTC, ETH', 'both', 'Days')
on conflict (strategy_key) do update set match_label = excluded.match_label, public_name = excluded.public_name, summary = excluded.summary,
  detail = excluded.detail, family = excluded.family, timeframe = excluded.timeframe, markets = excluded.markets,
  direction = excluded.direction, typical_hold = excluded.typical_hold, updated_at = now();

-- Lookup by strategy_key OR by today's label (prop_strategies.name or the level-stream label). Returns null if unknown.
create or replace function public.pub_strategy_public(p text)
returns jsonb language sql stable set search_path to 'public' as $$
  select jsonb_build_object('key', s.strategy_key, 'name', s.public_name, 'summary', s.summary, 'detail', s.detail,
           'family', s.family, 'timeframe', s.timeframe, 'markets', s.markets, 'direction', s.direction, 'typical_hold', s.typical_hold)
    from strategy_public s
    left join prop_strategies g on g.strategy_key = s.strategy_key
   where s.show and (s.strategy_key = p or s.match_label = p or g.name = p)
   limit 1;
$$;

-- Every public strategy with its stage and forward record (not backtests). Stage: live | testing | retired.
create or replace function public.pub_strategies()
returns jsonb language sql stable set search_path to 'public' as $$
  select coalesce(jsonb_agg(x order by x->>'stage', (x->>'forward_graded')::int desc nulls last), '[]'::jsonb) from (
    select pub_strategy_public(s.strategy_key)
        || jsonb_build_object(
             'stage', case when g.status = 'live' or s.strategy_key like 'lvl_%' then 'live' when g.status = 'paper' then 'testing' else 'retired' end,
             'forward_graded', f.n, 'forward_net_r', f.net_r, 'forward_avg_r', f.avg_r, 'forward_win_pct', f.win_pct,
             'sample_ok', coalesce(f.n, 0) >= 30) x
      from strategy_public s
      left join prop_strategies g on g.strategy_key = s.strategy_key
      left join lateral (select count(p.r_net) n, round(sum(p.r_net), 2) net_r, round(avg(p.r_net), 2) avg_r,
                                round(100.0 * count(*) filter (where p.r_net > 0) / nullif(count(p.r_net), 0)) win_pct
                           from prop_signals p where p.strategy_key = s.strategy_key and not p.is_backtest) f on true
     where s.show and s.strategy_key <> 'my_plans') q;
$$;
revoke all on function public.pub_strategy_public(text) from public, anon, authenticated;
revoke all on function public.pub_strategies() from public, anon, authenticated;
