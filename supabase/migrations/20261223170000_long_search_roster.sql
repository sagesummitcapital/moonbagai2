-- Stavros 2026-12-23: "find a winning long strategy. i need to be making money in both directions" + "keep searching and finding new strategies".
-- Approved by Stavros 2026-12-23 14:25Z and applied the same day (the atr4 rename was applied as long_search_scanner_fix). Research: research/longs/README.md. Undo: unschedule cron mb_longsearch_scan, set both strategies to status 'off'.
-- 1) pb1h_long, STANDBY: buy limit halfway down a strong bounce. The market gate can only turn it on when BTC is up 15%+ over 30 days
--    (the lab rows carry no trend/volatility tag on purpose, so no other market type can switch it on).
-- 2) fbo4h_short, PAPER + LAB ONLY (never sent): short a failed breakout of the 7-day high. For BTC downtrend + high volatility. Sending it needs his OK.
insert into prop_strategies (strategy_key, name, how, tf, coins, status, lab_only, time_stop_bars, status_reason, source_cr, rt_run, rt_n, rt_avg_r, rt_at, rt_verdict)
select k, nm, how, tf, array['BTC','AAVE','APT','ARB','AVAX','BCH','BNB','DOGE','DOT','ENA','ETH','HYPE','INJ','LINK','LTC','NEAR','OP','SEI','SOL','SUI','TIA','UNI','XRP','ZEC'],
       st, lab, tsb, why, 'Stavros 2026-12-23 long search', run, n, r, now(), 'regime_only'
  from (values
   ('pb1h_long', '1H pullback halfway down a strong bounce', '1h', 'standby', false, 132, 'rt:pb1h_long', 190, 0.233,
    'Long. The last 48-hour swing is at least 6 ATR(14) and price has not yet come back to its midpoint. Buy limit at the midpoint, good for 24 hours, stop 5% below, target 2R, out after about 5 days. Only when BTC is up more than 15% over 30 days.',
    'standby: goes live on its own when BTC is up more than 15% over 30 days. Weak points: that condition was found after the main search, so it has no unseen data behind it; in 2025 it lost slightly.'),
   ('fbo4h_short', '4H failed breakout', '4h', 'paper', true, 60, null, 239, 0.427,
    'Short. A coin breaks above its prior 42-candle (7-day) high by at least half an ATR(14), then a 4H candle closes back under that high. Entry at that close, stop 5% above, target 3R, out after 60 candles. Only for BTC downtrend + high volatility.',
    'Lab tracking only (never sent). +0.43R over 239 trades in this market since 2018; lost in 2023 and 2024. Waiting for Stavros OK.')) v(k, nm, tf, st, lab, tsb, run, n, r, how, why)
on conflict (strategy_key) do nothing;

-- the tested trades, so the market gate judges the long by the same bar as the rest
do $$
begin
  if not exists (select 1 from lab_rt_trials where run_key = 'rt:pb1h_long') then
    perform lab_rt_run('rt:pb1h_long', 'pb1h_long', 'pullback', jsonb_build_object('tf', '1h', 'stop_pct', 5, 'target_r', 2, 'max_open', 2, 'variants_tried', 80000,
        'market', 'BTC 30-day return above 15% only', 'costs', 'fees, slippage and real BloFin funding are inside r_net',
        'weak_points', 'market condition found after the main search, no unseen data for it'), false,
      jsonb_build_object('hypothesis', 'In a strong BTC rally, half-retraces of a sharp bounce get bought.', 'source', 'research/longs 2026-12-23', 'dataset', 'BloFin 1h, 24 coins, 2023-01 to 2026-12'));
    insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars, outcome, fill_at, exit_at, r_net)
    select 'rt:pb1h_long', 'pb1h_long',
           (array['BTC','ETH','SOL','XRP','BNB','DOGE','AVAX','LINK','SUI','HYPE','AAVE','APT','ARB','BCH','DOT','ENA','INJ','LTC','NEAR','OP','SEI','TIA','UNI','ZEC'])[split_part(x, ',', 1)::int],
           '1h', 'long', to_timestamp(split_part(x, ',', 2)::bigint * 3600), 100, 95, 110, 24, 120, 'scan',   -- entry/stop/tp are index values (100 = entry); real prices are in research/longs/pb1h_long_trades.csv
           to_timestamp(split_part(x, ',', 2)::bigint * 3600), to_timestamp((split_part(x, ',', 2)::bigint + split_part(x, ',', 3)::int) * 3600), split_part(x, ',', 4)::numeric / 100
      from unnest(string_to_array('5,465604,30,-103;2,465621,72,197;6,465784,65,-104;5,465788,121,-55;23,466523,9,-102;4,466530,2,-103;2,466569,79,-105;15,466569,35,-102;18,466634,24,-103;5,466704,121,-27;6,466707,65,198;23,466784,121,-23;12,466862,77,-108;11,466907,121,-34;23,467011,121,101;1,467079,121,-72;5,467151,57,-103;7,468781,103,-102;3,468783,56,-103;23,469009,115,-103;8,469012,59,-103;11,469123,38,-102;18,469135,18,-103;14,469178,89,-102;12,469185,64,198;3,469264,3,-103;19,469267,121,50;6,469298,121,56;12,471702,31,200;3,471711,22,199;8,471754,100,197;3,471758,92,197;11,471857,50,196;4,471879,117,196;1,471925,121,-6;21,471997,72,196;5,472047,121,28;1,472071,121,98;12,472175,16,-104;3,472197,18,199;7,472197,4,-104;8,472261,21,-103;9,472261,7,-103;7,472286,59,198;6,472287,87,-105;7,472356,13,-103;8,472370,17,-103;21,472376,5,-103;17,472430,55,196;3,472691,83,198;4,472691,1,-103;12,472715,55,194;19,472784,17,198;11,472791,60,-103;4,472823,28,-104;5,472866,121,65;7,472929,31,197;20,472966,60,-107;2,473054,121,83;8,473054,65,192;7,473121,40,195;23,473165,12,197;17,473181,44,-112;2,473182,121,15;9,473262,19,-106;4,473281,121,-5;4,474397,63,190;5,474397,50,201;20,474463,9,-103;12,474470,24,-106;15,474481,121,-83;2,474494,72,196;19,474566,20,-105;24,474629,95,189;5,474640,113,206;3,474735,27,195;4,474761,24,193;2,474762,18,197;20,474784,57,184;2,474785,108,186;1,474847,38,193;5,474903,5,-103;15,474904,4,-103;12,474968,65,-115;9,474975,23,195;15,475004,29,-107;13,475059,15,-106;21,475059,25,194;21,475090,26,-107;12,475093,23,195;14,475116,8,-103;9,475117,7,-104;3,475136,8,199;5,475165,18,-104;7,475169,7,-103;9,475176,8,-103;12,475188,29,196;19,475212,5,-103;3,475224,3,-103;7,475225,22,-104;22,475247,7,-103;13,475264,5,199;21,475289,29,-104;3,475290,20,-104;2,475310,76,194;17,475381,17,197;5,475406,121,92;14,475406,25,196;12,475431,80,-114;9,477031,92,192;5,477032,55,195;6,480081,31,-104;15,480082,59,-106;5,480322,121,-8;4,480326,121,-61;4,480830,71,192;20,480857,14,198;1,480881,47,195;11,480907,40,-109;17,480945,2,-103;3,480949,112,187;1,480981,121,50;18,481067,65,-110;22,481112,14,-103;23,481130,17,-104;14,481167,35,197;5,481189,26,196;6,481216,21,-104;12,481216,21,-105;16,481255,11,-104;7,481262,9,-104;11,481280,20,198;13,481280,39,196;21,481323,97,-113;20,481329,121,110;2,481420,108,188;13,481453,13,196;3,481480,121,-51;22,481541,45,-112;11,481591,14,-103;23,481734,58,-106;7,481735,72,-106;4,481798,22,-103;8,485070,53,-106;12,485070,27,-103;1,485098,121,161;14,485172,14,200;22,485196,20,199;24,485243,36,198;10,485262,37,-106;7,485290,9,-103;20,485336,22,-104;22,485336,18,-104;18,485398,82,-108;10,485401,121,191;8,485483,121,-72;9,485531,3,-103;2,485555,46,-105;15,485630,83,-109;13,485632,58,195;4,486985,36,-106;5,486985,121,102;3,487021,17,-104;2,493685,62,-103;10,493691,24,-101;6,493715,23,198;6,493742,121,140;9,493825,80,194;11,493909,103,193;2,493910,121,-37;2,496493,121,85;6,496493,2,199;12,496497,20,-103;10,496544,80,194;14,496634,13,-103;22,496634,51,-103;10,496647,121,-17;8,496700,63,-106;23,496777,12,199;20,496803,43,198;15,496805,52,197;16,496855,33,-105;6,496857,100,-107;23,496894,47,-105;19,496942,41,198;17,496959,100,196;2,496988,91,-105;8,497063,20,-103;5,497186,121,60;6,497186,37,198', ';')) x;
  end if;
end $$;

create or replace function public.mb_ps_scan_longsearch(p_since timestamptz)
 returns int language plpgsql security definer set search_path to 'public' as $$
declare k record; r record; n int := 0; v_id text; ts_ timestamptz[]; h_ numeric[]; l_ numeric[]; c_ numeric[]; m int; i int; j int; hi int; lo int; atr numeric; lim numeric; lw numeric;
begin
  -- pb1h_long
  for k in select unnest(coins) a from prop_strategies where strategy_key = 'pb1h_long' and status <> 'off' loop
    select array_agg(ts order by ts), array_agg(h order by ts), array_agg(l order by ts), array_agg(c order by ts) into ts_, h_, l_, c_
      from candles where asset = k.a and tf = '1h' and ts > p_since - interval '110 hours' and ts + interval '1 hour' <= now();
    m := coalesce(array_length(ts_, 1), 0);
    for i in 98..m loop
      continue when ts_[i] + interval '1 hour' < p_since or ts_[i] - ts_[i - 97] > interval '100 hours';
      hi := i;
      for j in i - 47..i loop if h_[j] > h_[hi] then hi := j; end if; end loop;
      continue when hi = i;
      lo := hi;
      for j in greatest(1, hi - 48)..hi loop if l_[j] < l_[lo] then lo := j; end if; end loop;
      select avg(greatest(h_[q] - l_[q], abs(h_[q] - c_[q - 1]), abs(l_[q] - c_[q - 1]))) into atr from generate_series(i - 13, i) q;
      continue when h_[hi] - l_[lo] < 6 * atr;
      lim := h_[hi] - 0.5 * (h_[hi] - l_[lo]);
      select min(l_[q]) into lw from generate_series(hi + 1, i) q;
      continue when lw <= lim;
      continue when exists (select 1 from prop_signals p where p.strategy_key = 'pb1h_long' and p.coin = k.a and not p.is_backtest
                              and (p.status in ('pending','filled') or p.exit_at > ts_[i] + interval '1 hour'));
      v_id := mb_ps_add_wide('pb1h_long', k.a, 'long', ts_[i], '1h', lim, lim * 0.95,
        format('%s bounced %s%% inside 4 days and is coming back; buy limit halfway down the bounce.', k.a, round((h_[hi] / l_[lo] - 1) * 100, 1)), false);
      update prop_signals set valid_until = signal_at + interval '24 hours' where strategy_key = 'pb1h_long' and coin = k.a and bar_ts = ts_[i] and status = 'pending';
      n := n + 1;
    end loop;
  end loop;

  -- fbo4h_short
  for r in
    with kk as (select unnest(coins) a from prop_strategies where strategy_key = 'fbo4h_short' and status <> 'off'),
    b as (select c.asset, c.ts, c.h, c.l, c.c, lag(c.c) over (partition by c.asset order by c.ts) pc from kk join candles c on c.asset = kk.a and c.tf = '4h'
            and c.ts > p_since - interval '260 hours' and c.ts + interval '4 hours' <= now()),
    w as (select *, max(h) over (q rows between 44 preceding and 3 preceding) hh, max(h) over (q rows between 2 preceding and current row) h3, count(*) over (q rows between 44 preceding and current row) nb,
                 avg(greatest(h - l, abs(h - pc), abs(l - pc))) over (q rows between 13 preceding and current row) atr4 from b window q as (partition by asset order by ts))
    select * from w where nb = 45 and ts + interval '4 hours' >= p_since and h3 > hh + 0.5 * atr4 and c < hh and pc >= hh order by ts loop
    continue when exists (select 1 from prop_signals p where p.strategy_key = 'fbo4h_short' and p.coin = r.asset and not p.is_backtest
                            and (p.status in ('pending','filled') or p.exit_at > r.ts + interval '4 hours'));
    v_id := mb_ps_add_wide('fbo4h_short', r.asset, 'short', r.ts, '4h', r.c, r.c * 1.05,
      format('%s broke its 7-day high and closed back under it.', r.asset), false);
    update prop_signals set tp = round(entry * 0.85, 8) where strategy_key = 'fbo4h_short' and coin = r.asset and bar_ts = r.ts and status = 'pending';
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.mb_ps_scan_longsearch(timestamptz) from public, anon, authenticated;
select cron.schedule('mb_longsearch_scan', '8 * * * *', $c$select public.mb_ps_scan_longsearch(now() - interval '3 hours')$c$);
