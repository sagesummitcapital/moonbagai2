-- Stavros 12/18: "i want down trend and up trend strategies, tested, active and on standby depending on market conditions".
-- 1) two new tested strategies. rs4h_bo passed the regime bar (BTC up 15%+: 386 trades, +0.35R, 4 of 4 years) so it starts on standby.
--    fb4h_long is the best sideways lead (324 trades, +0.41R) but lost in 2023 and 2026, so it is paper + lab only.
insert into prop_strategies (strategy_key, name, how, tf, coins, status, lab_only, time_stop_bars, status_reason, source_cr, rt_run)
select k, nm, how, '4h', array['AAVE','APT','ARB','AVAX','BCH','BNB','DOGE','DOT','ENA','ETH','HYPE','INJ','LINK','LTC','NEAR','OP','SEI','SOL','SUI','TIA','UNI','XRP','ZEC'],
       st, lab, 30, why, 'Stavros 2026-12-18 regime roster', 'rt:' || k
  from (values
   ('rs4h_bo', '4H breakout of a coin leading BTC', 'standby', false, 'Long. Coin is 5+ points ahead of BTC over 42 4H candles (7 days) and closes above the high of the prior 20 candles. Entry at that close, stop 3 ATR(14), target 2R, out after 30 candles.', 'standby: goes live on its own when BTC is up more than 15% over 30 days'),
   ('fb4h_long', '4H failed breakdown', 'paper', true, 'Long. A 4H candle trades under the low of the prior 20 candles and closes back above it, above its open. Entry at that close, stop 1.5 ATR(14), target 2R, out after 30 candles. Built for sideways BTC with low volatility.', 'Lab tracking only (never sent): strong in 2024 and 2025, lost in 2023 and 2026')) v(k, nm, st, lab, how, why)
on conflict (strategy_key) do nothing;

do $$
declare k record;
begin
  for k in select * from (values ('rs4h_bo','rel_bo20',3.0), ('fb4h_long','failed_bo20',1.5)) v(key, sig, st) loop
    continue when exists (select 1 from lab_rt_trials where run_key = 'rt:' || k.key);
    perform lab_rt_run('rt:' || k.key, k.key, 'regime_roster', jsonb_build_object('tf', '4h', 'stop_atr', k.st, 'variants_tried', 144), false,
      jsonb_build_object('source', 'regime scan 2026-12-18', 'dataset', 'bt_candles 4h'));
    insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars, outcome, fill_at, exit_at, r_net, regime_trend, regime_vol)
    select 'rt:' || k.key, k.key, s.asset, '4h', 'long', s.placed_at, b.c, b.c - k.st * b.atr, b.c + 2 * k.st * b.atr, 1, 30, 'scan', s.placed_at, s.exit_at, s.r_net, s.trend, s.vol
      from lab_regime_scan s join (select asset, ts, c, avg(h - l) over (partition by asset order by ts rows between 13 preceding and current row) atr from bt_candles where tf = '4h') b on b.asset = s.asset and b.ts = s.placed_at
     where s.sig = k.sig and s.side = 'long' and s.stop_atr = k.st and s.tf = '4h';
    update prop_strategies g set rt_n = x.n, rt_avg_r = x.a, rt_at = now(), rt_verdict = 'regime_only'
      from (select count(*) n, round(avg(r_net), 3) a from lab_rt_signals where run_key = 'rt:' || k.key) x where g.strategy_key = k.key;
  end loop;
end $$;

create or replace function public.mb_ps_scan_roster4h(p_since timestamptz)
 returns int language plpgsql security definer set search_path to 'public' as $$
declare r record; n int := 0; iv interval := interval '4 hours'; m numeric;
begin
  for r in
    with k as (select strategy_key, unnest(coins) a from prop_strategies where strategy_key in ('rs4h_bo','fb4h_long') and status <> 'off'),
    b as (select c.asset, c.ts, c.o, c.h, c.l, c.c, x.c bc from (select distinct a from k) q
            join candles c on c.asset = q.a and c.tf = '4h' and c.ts > p_since - 60 * iv and c.ts + iv <= now()
            join candles x on x.asset = 'BTC' and x.tf = '4h' and x.ts = c.ts),
    w as (select *, c / nullif(lag(c, 42) over q, 0) - bc / nullif(lag(bc, 42) over q, 0) gap,
                 max(h) over (partition by asset order by ts rows between 20 preceding and 1 preceding) hh,
                 min(l) over (partition by asset order by ts rows between 20 preceding and 1 preceding) ll,
                 avg(h - l) over (partition by asset order by ts rows between 13 preceding and current row) atr
            from b window q as (partition by asset order by ts))
    select k.strategy_key, w.* from w join k on k.a = w.asset
     where w.ts + iv >= p_since and w.atr is not null
       and ((k.strategy_key = 'rs4h_bo' and w.gap > 0.05 and w.c > w.hh) or (k.strategy_key = 'fb4h_long' and w.l < w.ll and w.c > w.ll and w.c > w.o))
     order by w.ts loop
    continue when exists (select 1 from prop_signals p where p.strategy_key = r.strategy_key and p.coin = r.asset and not p.is_backtest
                            and (p.status in ('pending','filled') or p.exit_at > r.ts + iv));
    m := case when r.strategy_key = 'rs4h_bo' then 3 else 1.5 end;
    perform mb_ps_add_wide(r.strategy_key, r.asset, 'long', r.ts, '4h', r.c, r.c - m * r.atr,
      case when r.strategy_key = 'rs4h_bo' then format('%s is %s points ahead of BTC over 7 days and closed above its 20-candle high.', r.asset, round(r.gap * 100, 1))
           else format('%s traded under its 20-candle low and closed back above it.', r.asset) end, false);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.mb_ps_scan_roster4h(timestamptz) from public, anon, authenticated;
select cron.schedule('mb_roster4h_scan', '7 * * * *', $c$select public.mb_ps_scan_roster4h(now() - interval '5 hours')$c$);

-- 2) the always-on breakouts join the same switch: sent only while a market type they pass in is on. Still scanned and graded.
update prop_strategies set status = 'standby', gate_sides = null, gate_regime = null, gate_changed_at = now(), updated_at = now(), exec_approved = false,
       status_reason = 'standby (Stavros 12/18 roster): active only while a market type it has proven itself in is on'
 where strategy_key in ('h60s2bo','h30s2bo','d20s1bo') and status = 'live' and gate_sides is null;
select mb_regime_gate();
