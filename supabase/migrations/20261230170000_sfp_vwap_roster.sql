-- Stavros 2026-12-30: "yes good job" to putting the daily SFP short and the monthly VWAP long on STANDBY. Research: research/sfp/README.md.
-- The nightly market gate switches each one on and off by itself:
--   sfp1d_short : only in BTC downtrend + high volatility
--   mvwap4h_long: only when BTC is up more than 15% over 30 days
-- Both are recorded with the 2R target, because the order desk always sends 2R (the research headline used 3R; both pass at 2R).
-- Undo: select cron.unschedule('mb_sfpvwap_scan'); update prop_strategies set status = 'off' where strategy_key in ('sfp1d_short', 'mvwap4h_long');
insert into prop_strategies (strategy_key, name, how, tf, coins, status, lab_only, time_stop_bars, status_reason, source_cr, rt_run, rt_n, rt_avg_r, rt_at, rt_verdict, gate_only)
select k, nm, how, tf, array['BTC','AAVE','APT','ARB','AVAX','BCH','BNB','DOGE','DOT','ENA','ETH','HYPE','INJ','LINK','LTC','NEAR','OP','SEI','SOL','SUI','TIA','UNI','XRP','ZEC'],
       'standby', false, tsb, why, 'Stavros 2026-12-30 SFP round', 'rt:' || k, n, r, now(), 'regime_only', gate
  from (values
   ('sfp1d_short', 'Daily swing failure (SFP) short', '1d', 10, 214, 0.481,
    'Short. Price sweeps above a daily swing high (higher than the 3 days either side, up to 120 days old, not touched since) and a daily candle closes back under it, the same day or within 2 days. Limit at that close, stop above the sweep high plus a quarter of ATR(14), target 2R, out after 10 days. Only for BTC downtrend + high volatility.',
    'standby: goes live on its own in a BTC downtrend with high volatility. Weak points: lost slightly in 2020, 2022 and 2024.', array['trend_down_vol_high']),
   ('mvwap4h_long', '4H reclaim of the monthly VWAP', '4h', 60, 207, 0.493,
    'Long. After at least 8 4H closes in a row under the VWAP of the calendar month (UTC), a 4H candle closes back above it. Limit at that close, stop under the low of that stretch minus a quarter of ATR(14), target 2R, out after 10 days. Only when BTC is up more than 15% over 30 days.',
    'standby: goes live on its own when BTC is up more than 15% over 30 days. Weak points: record starts in 2023, and trades bunch together in rallies.', array['btc_up15'])) v(k, nm, tf, tsb, n, r, how, why, gate)
on conflict (strategy_key) do nothing;

-- the tested trades the gate judges: coin, fill hour, hours held, stop distance (1/100 %), net R x100. Entry/stop/tp are index values (entry = 100).
do $$
declare z record;
begin
  for z in select * from (values
    ('sfp1d_short', 'sfp', '1d', 'short', 'down', 'high', 24, 'A swept daily swing high that fails traps late buyers in a falling market.', 'Coinbase 2018-2022 and BloFin 2023-2026, 24 coins',
     '14,421872,2,632,-102;1,421992,49,686,200;18,421992,241,1218,57;1,429360,241,657,104;18,429360,241,1333,41;2,429600,233,917,203;14,434952,241,1703,12;18,436248,39,386,-102;14,436248,241,411,143;8,436272,6,409,-103;8,436320,241,1467,42;1,436344,241,790,13;2,436344,241,1098,34;8,436680,3,701,-102;1,440520,97,940,-100;2,440520,82,866,-100;18,440520,89,983,-100;14,440520,89,1013,-100;8,440520,92,937,-100;1,440640,241,530,35;2,444552,82,347,202;11,450000,8,884,-101;11,450240,3,1967,-101;11,450384,13,993,200;1,451032,66,312,201;1,451416,241,666,60;2,451536,241,1085,123;11,451560,241,1220,152;8,451584,181,963,202;15,451584,116,694,201;3,451608,241,1732,120;8,456696,30,538,-102;23,456696,40,901,-101;11,456696,28,653,-102;3,456696,40,684,-101;6,456720,3,266,-105;7,456984,241,1432,122;24,457512,123,708,-100;6,459360,241,1238,23;15,459432,45,518,200;1,459480,241,997,46;14,459480,241,1549,99;11,459481,241,1965,153;8,459576,2,507,-103;8,459600,20,475,-102;3,459936,9,821,-101;8,459960,241,1437,85;18,460008,42,446,-102;1,460080,241,635,41;23,460080,241,1162,43;6,460128,241,2214,-21;14,460776,52,1636,-100;2,461880,22,303,-104;15,461880,62,370,-102;6,461904,61,257,201;18,461928,36,572,-102;1,461976,241,1422,37;18,461976,241,1601,45;6,462240,241,976,-44;8,462312,121,599,202;15,462312,241,845,-2;7,462312,241,850,26;24,463728,152,995,-99;6,463752,7,934,-101;4,468528,241,1047,49;3,470376,17,270,199;19,470376,42,396,198;11,470400,241,641,51;1,470424,241,943,2;2,470424,241,691,31;5,470424,241,1060,20;6,470424,241,846,51;18,470424,241,1166,38;1,470712,40,363,-105;17,470712,51,646,-104;11,470808,58,632,-102;18,470832,13,651,-102;21,470832,241,2300,23;9,474000,41,1008,-101;22,476040,241,1151,152;2,476208,37,424,200;7,476328,18,301,-103;6,476352,241,793,121;12,476352,33,366,-101;1,476400,212,483,-99;15,476400,241,647,21;24,476400,241,604,-56;3,476424,196,977,-96;16,476424,160,1215,205;19,476424,192,1374,-98;22,477960,241,1146,37;4,478032,63,908,-100;11,478032,15,393,-104;5,478896,19,462,-103;18,479328,241,504,82;13,479472,176,655,-98;16,483600,4,362,199;4,483624,241,2886,18;14,483624,34,1273,-101;24,483624,241,2124,68;8,483696,58,613,202;11,483696,241,1802,111;5,483960,241,332,-38;1,484032,87,509,-102;4,484032,241,828,175;6,484032,87,796,-99;8,484032,108,889,-98;9,484032,128,845,-98;10,484032,29,1434,-100;15,484128,99,454,204;18,484128,83,315,206;21,484128,10,282,-104;1,484152,82,239,201;2,484152,53,281,201;13,484176,65,682,199;22,484200,20,442,199;10,484536,4,564,-102;4,484608,225,829,-94;5,489336,155,540,204;9,489336,64,605,202;11,489336,160,775,205;15,489336,66,488,201;16,489336,61,889,197;19,489336,65,529,202;21,489336,160,699,196;23,489336,148,742,202;1,489360,153,397,204;2,489360,163,819,201;3,489360,136,717,203;12,489360,150,1026,197;18,489600,24,474,-102;22,489600,241,1392,186;15,489648,241,1124,157;18,489672,241,1125,141;23,489672,2,957,-101;23,489696,241,2741,81;14,489864,19,441,199;16,490152,241,1903,11;8,490200,3,250,-105;3,490224,34,253,203;13,490224,38,312,201;14,490224,241,453,33;1,490248,241,328,124;5,490248,241,432,56;2,490272,89,856,-100;8,490368,136,573,206;13,490368,65,520,200;17,490368,137,800,196;18,490368,28,318,200;20,490368,27,453,198;11,490392,188,670,201;2,490416,241,789,86;21,490416,241,1793,85;14,490632,241,813,-6;23,490656,241,808,94;10,491712,241,2014,15;17,492096,28,713,-109;14,492168,18,388,197;1,492240,153,402,-104;2,492240,164,577,-101;3,492240,55,614,199;5,492240,55,279,195;7,492240,55,473,198;22,492240,241,1049,89;8,492264,241,677,78;18,492264,241,740,64;19,492288,63,1717,-102;5,492360,40,348,-104;11,492360,22,569,199;10,492384,137,956,-94;2,492408,95,495,200;3,492408,86,529,201;16,492408,39,405,204;1,492432,241,571,-46;7,492552,61,617,-100;9,492552,53,771,-101;2,492624,52,714,-102;5,492624,52,442,-103;9,492624,56,752,-101;10,492624,56,748,-104;22,492624,57,661,-101;23,492624,192,657,202;19,494592,28,1256,200;16,494616,241,2696,45;10,494904,151,679,198;17,494904,186,1262,201;23,494928,241,1724,54;24,494928,241,1801,86;16,495048,180,1062,207;4,498744,241,1072,77;8,498840,130,527,202;14,498840,167,773,199;20,498864,241,1338,46;3,498936,32,386,199;5,498936,31,233,198;6,498936,37,488,199;10,498936,83,855,201;13,498936,62,604,-102;16,498936,71,756,200;19,498936,21,891,-101;24,498984,26,672,200;13,499008,241,2216,31;19,499008,241,2353,100;24,499032,241,2205,116;16,499104,20,532,200;10,499272,27,733,-102;7,499320,26,427,-103;23,499320,21,684,-102;9,499368,39,367,200;11,499368,241,516,103;6,499392,47,600,-102;2,499416,83,836,-100;20,499488,93,497,201;23,499560,28,567,-102'),
    ('mvwap4h_long', 'vwap', '4h', 'long', null, null, 4, 'In a strong BTC rally, taking back the month''s average price restarts the move.', 'BloFin 4h, 24 coins, 2023-01 to 2026-12',
     '5,465752,153,502,-108;6,465768,75,573,-104;18,466532,34,785,199;3,466676,241,694,-31;15,466676,241,615,12;13,466708,114,1472,-102;4,466788,33,390,-103;2,466820,229,333,201;23,466820,199,413,-105;1,466836,229,418,205;8,466836,241,553,71;13,466840,226,1171,196;7,466844,241,561,137;5,466852,241,520,85;12,466852,87,626,-106;4,466856,241,829,-6;18,466984,85,364,200;3,466988,9,427,199;11,466988,77,386,199;14,466988,237,369,-109;12,466992,79,762,196;15,466996,110,419,195;23,467052,173,608,-107;6,467056,196,828,-101;14,469064,222,1568,-97;7,469108,148,881,199;11,469188,74,672,199;15,469204,241,564,59;9,469208,241,821,16;8,469236,164,707,197;2,469240,241,583,-47;4,469240,3,2202,200;6,469240,190,659,197;13,469240,24,484,198;19,469240,21,759,199;20,469240,241,1302,168;23,469240,241,823,138;12,469244,241,1055,3;9,471696,241,1468,40;21,471696,241,1387,-6;23,471852,56,613,196;2,471960,135,343,186;24,471964,121,508,192;21,471968,61,551,196;12,471972,125,833,-101;1,471984,111,299,207;14,471984,113,456,-107;11,471996,2,432,-103;22,472084,41,1277,198;19,472092,5,783,-102;17,472232,161,1352,-103;18,472236,151,675,-106;11,472244,59,1104,-102;8,472320,241,740,78;9,472340,51,883,-103;12,472352,241,882,-56;24,472360,26,653,-103;11,472412,241,1354,64;3,472732,75,910,198;17,472736,116,1553,197;11,472780,71,550,-104;6,472920,106,758,-105;23,472920,105,718,-108;11,472932,241,1295,30;18,472932,94,628,-109;1,473040,241,542,-28;2,473048,241,609,57;9,473048,155,1376,194;6,473112,241,965,-75;8,473112,241,1150,-27;23,473116,106,1055,193;18,473136,241,797,9;24,474384,110,564,191;22,474484,84,888,-106;12,474656,98,676,188;14,474660,64,556,190;18,474660,64,423,188;17,474692,75,1041,193;7,474712,129,860,185;8,474712,121,697,180;3,474716,62,1064,193;9,474716,46,1002,-106;13,474720,241,1040,125;9,474784,124,2048,-110;3,474876,32,659,-110;22,474896,12,1211,-102;8,474900,6,570,-105;17,474900,8,1113,-102;8,474936,241,1333,-98;4,474940,241,1532,-28;7,474940,166,1777,191;17,474940,241,2599,-5;21,474940,241,2608,29;9,474944,241,2700,-15;18,474956,241,2169,-22;14,474988,241,2664,-68;4,475224,8,1003,-101;1,475272,241,1124,18;14,475280,195,2031,197;4,475288,241,1157,-30;6,475300,241,2444,143;18,475360,241,1453,64;11,475368,241,1651,-52;2,475388,241,1658,-60;8,475396,241,1818,-76;24,475404,241,2323,-66;21,475420,143,1550,-109;15,480072,38,303,-107;17,480076,241,1298,-18;11,481036,241,1206,39;23,481036,180,1188,191;20,481044,123,1364,195;22,481044,171,1331,192;24,481052,241,2169,0;17,481432,174,1001,-117;22,481440,44,750,194;3,481460,146,651,-119;2,481468,60,490,192;1,481472,20,351,196;6,481488,118,1127,-110;4,481552,54,1528,-103;1,481644,127,476,196;2,481648,194,865,-105;4,481648,241,2416,-40;8,481648,241,2112,-31;3,481652,190,1345,-106;18,481796,48,2499,-101;1,485160,46,383,198;14,485160,29,729,200;18,485160,241,1235,59;2,485164,35,457,198;3,485168,32,444,197;9,485168,38,937,198;4,485188,29,538,197;8,485188,67,943,197;17,485188,62,1287,198;23,485188,20,906,199;13,485189,28,1027,198;19,485192,25,980,199;22,485192,241,1706,-9;16,485196,58,1693,198;12,485200,241,1212,9;20,485200,53,1342,198;21,485200,241,1340,57;14,485432,22,380,-105;8,485440,5,831,-102;15,485440,5,794,-102;19,485440,241,1011,-55;20,485440,5,901,-101;23,485440,241,1150,47;24,485440,12,618,-102;14,485504,41,626,197;4,485512,45,399,-107;7,485512,217,899,-109;15,485512,96,775,-105;18,485520,193,548,-115;13,485524,202,1419,-105;21,485528,185,1232,-103;12,485536,199,1531,-105;22,485548,20,1557,-101;8,485624,89,719,-106;11,493684,241,1344,-55;23,493724,23,338,-106;7,493740,7,320,-105;18,493844,56,119,183;12,493852,7,433,-104;19,493892,13,386,197;12,493900,109,647,195;13,493900,60,677,198;1,496780,12,218,198;4,496780,241,459,-17;6,496780,12,363,198;3,496788,241,384,-43;8,496788,22,362,199;24,496788,8,734,199;2,496792,241,682,-13;10,496792,169,543,-113;16,496792,165,1487,-104;19,496792,65,881,198;1,496928,29,228,-108;18,496988,91,396,-107;23,497000,129,924,197;5,497004,220,477,191;4,497052,31,614,-103;1,497060,169,514,196;3,497060,19,450,-103;11,497060,36,860,-102;20,497060,35,1113,-102;13,497080,58,1272,199;7,497128,34,617,198;15,497128,241,1281,120;18,497128,93,685,196;10,497132,241,1032,89;17,497132,15,1007,199;20,497132,31,1131,199;11,497136,241,1258,150;2,497140,78,524,196;3,497140,220,892,194;9,497140,80,1499,198;12,497140,241,2338,106;14,497140,106,1515,198;16,497140,62,1905,199;22,497144,241,2011,78;21,497148,71,1295,198;4,497152,241,1038,74;6,497152,241,1087,66;8,497152,241,1313,190')) v(k, fam, tf, side, tr, vo, vb, hyp, ds, rows_) loop
    continue when exists (select 1 from lab_rt_trials t where t.run_key = 'rt:' || z.k);
    perform lab_rt_run('rt:' || z.k, z.k, z.fam, jsonb_build_object('tf', z.tf, 'target_r', 2, 'hold_hours', 240, 'variants_tried', 9400, 'costs', 'fees, slippage and funding are inside r_net',
      'market', case when z.tr is null then 'BTC 30-day return above 15% only' else 'BTC downtrend + high volatility only' end), false,
      jsonb_build_object('hypothesis', z.hyp, 'source', 'research/sfp 2026-12-30', 'dataset', z.ds));
    insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars, outcome, fill_at, exit_at, r_net, regime_trend, regime_vol)
    select 'rt:' || z.k, z.k,
           (array['BTC','ETH','SOL','XRP','BNB','DOGE','AVAX','LINK','SUI','HYPE','AAVE','APT','ARB','BCH','DOT','ENA','INJ','LTC','NEAR','OP','SEI','TIA','UNI','ZEC'])[a[1]],
           z.tf, z.side, to_timestamp(a[2]::bigint * 3600), 100, 100 - q.d * a[4] / 100.0, 100 + q.d * 2 * a[4] / 100.0, z.vb, 240, 'scan',
           to_timestamp(a[2]::bigint * 3600), to_timestamp((a[2] + a[3])::bigint * 3600), a[5] / 100.0, z.tr, z.vo
      from unnest(string_to_array(z.rows_, ';')) x, lateral (select string_to_array(x, ',')::int[] a, case when z.side = 'long' then 1 else -1 end d) q;
  end loop;
end $$;

-- every daily SFP short of one coin (read only). Days come from complete 4H candles, else the daily candle.
create or replace function public.mb_sfp1d_calc(p_coin text)
 returns table (bar_ts timestamptz, entry numeric, stop numeric) language plpgsql stable security definer set search_path to 'public' as $$
declare ts_ timestamptz[]; h_ numeric[]; l_ numeric[]; c_ numeric[]; m int; i int; j int; p int; ok boolean; hit boolean; same boolean; top numeric; atrd numeric;
  ap numeric[] := '{}'; ax int[] := '{}'; pp numeric[] := '{}'; ps int[] := '{}'; np numeric[]; nx int[]; kp numeric[]; ks int[];
begin
  with q as (select date_trunc('day', k.ts, 'UTC') d, k.ts, k.h, k.l, k.c from candles k where k.asset = p_coin and k.tf = '4h'),
  f as (select d, max(h) h, min(l) l, (array_agg(c order by ts desc))[1] c from q group by d having count(*) = 6),
  u as (select f.d, f.h, f.l, f.c from f union all
        select k.ts, k.h, k.l, k.c from candles k where k.asset = p_coin and k.tf = '1d' and not exists (select 1 from f where f.d = k.ts))
  select array_agg(u.d order by u.d), array_agg(u.h order by u.d), array_agg(u.l order by u.d), array_agg(u.c order by u.d) into ts_, h_, l_, c_
    from u where u.d + interval '1 day' <= now() and u.d > now() - interval '300 days';
  m := coalesce(array_length(ts_, 1), 0);
  for i in 8..m loop
    p := i - 4; ok := true;   -- a swing high counts once 3 later days have closed
    for j in 1..3 loop if h_[p - j] >= h_[p] or h_[p + j] > h_[p] then ok := false; end if; end loop;
    if ok then ap := ap || h_[p]; ax := ax || (i - 1 + 120); end if;
    hit := false; same := false; np := '{}'; nx := '{}'; kp := '{}'; ks := '{}';
    for j in 1..coalesce(array_length(pp, 1), 0) loop
      if c_[i] < pp[j] then hit := true; elsif i - ps[j] < 2 then kp := kp || pp[j]; ks := ks || ps[j]; end if;
    end loop;
    for j in 1..coalesce(array_length(ap, 1), 0) loop
      continue when ax[j] < i;
      if h_[i] > ap[j] then
        if c_[i] < ap[j] then hit := true; same := true; else kp := kp || ap[j]; ks := ks || i; end if;
      else np := np || ap[j]; nx := nx || ax[j]; end if;
    end loop;
    ap := np; ax := nx; pp := kp; ps := ks;
    continue when not hit or i < 21;
    top := case when same then h_[i] else greatest(h_[i - 2], h_[i - 1], h_[i]) end;
    select avg(greatest(h_[g] - l_[g], abs(h_[g] - c_[g - 1]), abs(l_[g] - c_[g - 1]))) into atrd from generate_series(i - 13, i) g;
    bar_ts := ts_[i]; entry := c_[i]; stop := greatest(c_[i] * 1.01, top + 0.25 * atrd);
    return next;
  end loop;
end $$;

-- every monthly VWAP reclaim of one coin in the last 2 months (read only)
create or replace function public.mb_mvwap4h_calc(p_coin text)
 returns table (bar_ts timestamptz, entry numeric, stop numeric) language plpgsql stable security definer set search_path to 'public' as $$
declare b record; mo timestamptz; pv numeric := 0; vv numeric := 0; n int := 0; lo numeric; first_ts timestamptz;
begin
  select min(k.ts) into first_ts from candles k where k.asset = p_coin and k.tf = '4h';
  for b in
    with x as (select k.ts, k.h, k.l, k.c, k.v, lag(k.c) over (order by k.ts) pc from candles k
                where k.asset = p_coin and k.tf = '4h' and k.ts + interval '4 hours' <= now() and k.ts >= date_trunc('month', now(), 'UTC') - interval '1 month 4 days')
    select x.*, avg(greatest(x.h - x.l, abs(x.h - x.pc), abs(x.l - x.pc))) over (order by x.ts rows between 13 preceding and current row) atr4 from x order by x.ts loop
    if mo is distinct from date_trunc('month', b.ts, 'UTC') then mo := date_trunc('month', b.ts, 'UTC'); pv := 0; vv := 0; n := 0; lo := null; end if;
    pv := pv + (b.h + b.l + b.c) / 3 * b.v * b.c; vv := vv + b.v * b.c;   -- dollar volume, as tested
    if vv > 0 and b.c < pv / vv then n := n + 1; lo := least(lo, b.l); continue; end if;
    if n >= 8 and first_ts <= mo and mo >= date_trunc('month', now(), 'UTC') - interval '1 month' then
      bar_ts := b.ts; entry := b.c; stop := least(b.c * 0.99, least(lo, b.l) - 0.25 * b.atr4);
      return next;
    end if;
    n := 0; lo := null;
  end loop;
end $$;

create or replace function public.mb_ps_scan_sfpvwap(p_since timestamptz)
 returns int language plpgsql security definer set search_path to 'public' as $$
declare r record; n int := 0; v_id text; v_close timestamptz;
begin
  for r in
    select g.strategy_key k, g.tf, 'short' side, x.coin, s.bar_ts, s.entry, s.stop, format('%s swept a daily swing high and closed back under it.', x.coin) why
      from prop_strategies g, unnest(g.coins) x(coin), lateral mb_sfp1d_calc(x.coin) s where g.strategy_key = 'sfp1d_short' and g.status <> 'off' and s.bar_ts + interval '1 day' >= p_since
    union all
    select g.strategy_key, g.tf, 'long', x.coin, s.bar_ts, s.entry, s.stop, format('%s closed back above its monthly VWAP after at least 8 4H closes under it.', x.coin)
      from prop_strategies g, unnest(g.coins) x(coin), lateral mb_mvwap4h_calc(x.coin) s where g.strategy_key = 'mvwap4h_long' and g.status <> 'off' and s.bar_ts + interval '4 hours' >= p_since
    order by 5 loop
    v_close := r.bar_ts + mb_tf_iv(r.tf);
    continue when exists (select 1 from prop_signals p where p.strategy_key = r.k and p.coin = r.coin and not p.is_backtest
                            and (p.bar_ts = r.bar_ts or p.status in ('pending', 'filled') or p.exit_at > v_close));
    v_id := mb_ps_add_wide(r.k, r.coin, r.side, r.bar_ts, r.tf, r.entry, r.stop, r.why, false);
    if v_id is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.mb_sfp1d_calc(text) from public, anon, authenticated;
revoke all on function public.mb_mvwap4h_calc(text) from public, anon, authenticated;
revoke all on function public.mb_ps_scan_sfpvwap(timestamptz) from public, anon, authenticated;
select cron.schedule('mb_sfpvwap_scan', '11 * * * *', $c$select public.mb_ps_scan_sfpvwap(now() - interval '3 hours')$c$);
