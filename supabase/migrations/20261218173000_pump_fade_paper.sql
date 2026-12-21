-- Stavros 12/18: "review all strategies with this new idea - lets get back to having strategies" + "look at lower timeframes".
-- Best lead for BTC downtrend + high volatility: short a coin that ran far ahead of BTC, on the first close under the prior candle's low.
-- PAPER + LAB ONLY: tracked and graded, never sent, never auto-promoted. Going live needs his OK.
insert into prop_strategies (strategy_key, name, how, tf, coins, status, lab_only, time_stop_bars, status_reason, source_cr, rt_run)
select k, nm, how, tf, array['AAVE','APT','ARB','AVAX','BCH','BNB','DOGE','DOT','ENA','ETH','HYPE','INJ','LINK','LTC','NEAR','OP','SEI','SOL','SUI','TIA','UNI','XRP','ZEC'],
       'paper', true, 30, 'Lab tracking only (never sent). Built for BTC trend down + volatility high; waiting for Stavros OK.', 'Stavros 2026-12-18 regime review', 'rt:' || k
  from (values
   ('rf4h_pump', '4H fade of a coin that outran BTC', '4h', 'Short. Coin is 15+ points ahead of BTC over 42 4H candles (7 days) and closes under the prior candle low. Entry at that close, stop 1.5 ATR(14), target 2R, out after 30 candles. Only for BTC downtrend + high volatility.'),
   ('rf1h_pump', '1H fade of a coin that outran BTC', '1h', 'Short. Coin is 7.5+ points ahead of BTC over 42 1H candles and closes under the prior candle low. Entry at that close, stop 1.5 ATR(14), target 2R, out after 30 candles. Only for BTC downtrend + high volatility.')) v(k, nm, tf, how)
on conflict (strategy_key) do nothing;

create or replace function public.mb_ps_scan_relfade(p_key text, p_tf text, p_gap numeric, p_since timestamptz)
 returns int language plpgsql security definer set search_path to 'public' as $$
declare r record; n int := 0; iv interval := mb_tf_iv(p_tf);
begin
  for r in
    with coins as (select unnest(coins) a from prop_strategies where strategy_key = p_key and status <> 'off'),
    b as (select c.asset, c.ts, c.h, c.l, c.c, x.c bc from coins k
            join candles c on c.asset = k.a and c.tf = p_tf and c.ts > p_since - 60 * iv and c.ts + iv <= now()
            join candles x on x.asset = 'BTC' and x.tf = p_tf and x.ts = c.ts),
    w as (select asset, ts, c, lag(l) over q pl, c / nullif(lag(c, 42) over q, 0) - bc / nullif(lag(bc, 42) over q, 0) gap,
                 avg(h - l) over (partition by asset order by ts rows between 13 preceding and current row) atr from b window q as (partition by asset order by ts))
    select * from w where ts + iv >= p_since and gap > p_gap and c < pl order by ts loop
    -- one open trade per coin, as tested
    continue when exists (select 1 from prop_signals p where p.strategy_key = p_key and p.coin = r.asset and not p.is_backtest
                            and (p.status in ('pending','filled') or p.exit_at > r.ts + iv));
    perform mb_ps_add_wide(p_key, r.asset, 'short', r.ts, p_tf, r.c, r.c + 1.5 * r.atr,
      format('%s is %s points ahead of BTC over 42 %s candles and just closed under the prior candle low.', r.asset, round(r.gap * 100, 1), p_tf), false);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.mb_ps_scan_relfade(text, text, numeric, timestamptz) from public, anon, authenticated;

-- keep the test trades next to the other 4-year re-tests so the regime gate can read them if he approves
do $$
declare k record;
begin
  for k in select * from (values ('rf4h_pump','4h'), ('rf1h_pump','1h')) v(key, tf) loop
    continue when exists (select 1 from lab_rt_trials where run_key = 'rt:' || k.key);
    perform lab_rt_run('rt:' || k.key, k.key, 'relative_fade', jsonb_build_object('tf', k.tf, 'stop_atr', 1.5, 'variants_tried', 144), false,
      jsonb_build_object('hypothesis', 'In a BTC downtrend with high volatility, coins that outran BTC give it back.', 'source', 'regime scan 2026-12-18', 'dataset', 'bt_candles ' || k.tf));
    insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars, outcome, fill_at, exit_at, r_net, regime_trend, regime_vol)
    select 'rt:' || k.key, k.key, s.asset, k.tf, 'short', s.placed_at, b.c, b.c + 1.5 * b.atr, b.c - 3 * b.atr, 1, 30, 'scan', s.placed_at, s.exit_at, s.r_net, s.trend, s.vol
      from lab_regime_scan s join (select asset, ts, c, avg(h - l) over (partition by asset order by ts rows between 13 preceding and current row) atr from bt_candles where tf = k.tf) b on b.asset = s.asset and b.ts = s.placed_at
     where s.sig = 'rel_fade' and s.side = 'short' and s.stop_atr = 1.5 and s.tf = k.tf;
  end loop;
end $$;

select cron.schedule('mb_relfade_paper', '6 * * * *',
  $c$select public.mb_ps_scan_relfade('rf1h_pump','1h',0.075, now() - interval '3 hours'); select public.mb_ps_scan_relfade('rf4h_pump','4h',0.15, now() - interval '5 hours')$c$);
