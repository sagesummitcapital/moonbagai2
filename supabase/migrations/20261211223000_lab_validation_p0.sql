-- Strategy engine P0 (Stavros approved 2026-12-11): regime labels, fill-realistic re-test engine, one validation gate.
-- LAB ONLY: reads bt_candles, writes lab_* tables. Nothing here changes live strategies, signals, orders or sizing.
-- Data: bt_candles 4h was backfilled from BloFin to 2023-01-12 for the 24-coin universe on 2026-12-11.

-- 1) Daily bars rolled up from complete 4H days (UTC), so every coin with 4H history also has daily history.
create table if not exists public.lab_bars_1d (asset text, ts timestamptz, o numeric, h numeric, l numeric, c numeric, primary key (asset, ts));
alter table public.lab_bars_1d enable row level security;

create or replace function public.lab_bars_1d_refresh() returns int language sql security definer set search_path to 'public' as $$
  with d as (
    select asset, date_trunc('day', ts) d, (array_agg(o order by ts))[1] o, max(h) h, min(l) l, (array_agg(c order by ts desc))[1] c, count(*) n
      from bt_candles where tf = '4h' group by 1, 2)
  , ins as (insert into lab_bars_1d (asset, ts, o, h, l, c) select asset, d, o, h, l, c from d where n = 6
            on conflict (asset, ts) do update set o = excluded.o, h = excluded.h, l = excluded.l, c = excluded.c returning 1)
  select count(*)::int from ins;
$$;

-- 2) Market regime per UTC day, from BTC. The label for day D only uses closes up to D-1, so it is known at D's open.
--    trend: up (close > 50d avg and 20d > 50d), down (mirror), chop (anything else).
--    vol:   high when 20-day realized vol is above its trailing 365-day median, else low.
create table if not exists public.lab_regime (
  day date primary key, btc_close numeric, sma20 numeric, sma50 numeric, trend text, rv20 numeric, rv_med numeric, vol text);
alter table public.lab_regime enable row level security;

create or replace function public.lab_regime_refresh() returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  perform lab_bars_1d_refresh();
  with b as (select ts::date d, c, ln(c / lag(c) over (order by ts)) lr from lab_bars_1d where asset = 'BTC'),
  w as (select d,
          lag(c) over (order by d) c1,
          avg(c) over (order by d rows between 20 preceding and 1 preceding) s20,
          avg(c) over (order by d rows between 50 preceding and 1 preceding) s50,
          count(*) over (order by d rows between 50 preceding and 1 preceding) n50,
          stddev_samp(lr) over (order by d rows between 20 preceding and 1 preceding) * sqrt(365::numeric) rv
        from b),
  m as (select w.*, (select percentile_cont(0.5) within group (order by w2.rv) from w w2 where w2.d < w.d and w2.d >= w.d - 365 and w2.rv is not null) rv_med from w)
  insert into lab_regime (day, btc_close, sma20, sma50, trend, rv20, rv_med, vol)
  select d, c1, round(s20, 2), round(s50, 2),
         case when n50 < 50 then null when c1 > s50 and s20 > s50 then 'up' when c1 < s50 and s20 < s50 then 'down' else 'chop' end,
         round(rv, 4), round(rv_med::numeric, 4), case when rv is null or rv_med is null then null when rv > rv_med then 'high' else 'low' end
    from m
  on conflict (day) do update set btc_close = excluded.btc_close, sma20 = excluded.sma20, sma50 = excluded.sma50, trend = excluded.trend,
    rv20 = excluded.rv20, rv_med = excluded.rv_med, vol = excluded.vol;
  get diagnostics n = row_count;
  return n;
end $$;

-- 3) Re-test signals and runs (trials log: every variant ever evaluated is a row, so the multiple-testing count is honest).
create table if not exists public.lab_rt_signals (
  id bigserial primary key, run_key text not null, strategy_key text not null, asset text not null, tf text not null, side text not null,
  placed_at timestamptz not null,          -- open time of the bar whose close created the signal
  entry numeric not null, stop numeric not null, tp numeric not null, valid_bars int not null, hold_bars int not null,
  outcome text, fill_at timestamptz, exit_at timestamptz, r_gross numeric, r_net numeric, mfe_r numeric,
  regime_trend text, regime_vol text);
create index if not exists lab_rt_signals_run on public.lab_rt_signals (run_key);
alter table public.lab_rt_signals enable row level security;

create table if not exists public.lab_rt_trials (
  run_key text primary key, strategy_key text not null, family text not null, params jsonb not null default '{}'::jsonb,
  is_baseline boolean not null default false, created_at timestamptz not null default now(), verdict jsonb);
alter table public.lab_rt_trials enable row level security;

create or replace function public.lab_rt_run(p_run text, p_key text, p_family text, p_params jsonb, p_baseline boolean default false)
returns void language sql security definer set search_path to 'public' as $$
  delete from lab_rt_signals where run_key = p_run;
  insert into lab_rt_trials (run_key, strategy_key, family, params, is_baseline) values (p_run, p_key, p_family, p_params, p_baseline)
  on conflict (run_key) do update set strategy_key = excluded.strategy_key, family = excluded.family, params = excluded.params,
    is_baseline = excluded.is_baseline, created_at = now(), verdict = null;
$$;

-- bars helper: 4h from bt_candles, 1d from the rollup
create or replace function public.lab_rt_bars(p_asset text, p_tf text)
returns table(ts timestamptz, o numeric, h numeric, l numeric, c numeric) language sql stable set search_path to 'public' as $$
  select ts, o, h, l, c from bt_candles where asset = p_asset and tf = p_tf and p_tf <> '1d'
  union all select ts, o, h, l, c from lab_bars_1d where asset = p_asset and p_tf = '1d'
  order by 1;
$$;

-- 4) Generators: exact copies of the live rules (mb_ps_scan_4bo / mb_ps_scan_dbo / mb_ps_scan_ladder + mb_ps_add filters).
-- Breakout: close beyond the prior p_look bars' high/low with the daily 20>50 trend; stop p_atr x mean range of the prior 14 bars;
-- entry = limit at the signal close valid one bar (as live); TP 2R; cooldown 12 bars (4h) / 10 (1d); stop 0.25%..8% of price.
create or replace function public.lab_rt_gen_bo(p_run text, p_key text, p_asset text, p_tf text, p_look int, p_atr numeric, p_hold int)
returns int language plpgsql security definer set search_path to 'public' as $$
declare ts timestamptz[]; h numeric[]; l numeric[]; c numeric[]; dts timestamptz[]; dc numeric[];
  n int; nd int; i int; j int; hi numeric; lo numeric; s20 numeric; s50 numeric; atr numeric; st numeric; u numeric;
  last_l int := -999; last_s int := -999; cool int := case when p_tf = '1d' then 10 else 12 end; added int := 0; di int := 0;
begin
  select array_agg(x.ts order by x.ts), array_agg(x.h order by x.ts), array_agg(x.l order by x.ts), array_agg(x.c order by x.ts)
    into ts, h, l, c from lab_rt_bars(p_asset, p_tf) x;
  select array_agg(x.ts order by x.ts), array_agg(x.c order by x.ts) into dts, dc from lab_bars_1d x where x.asset = p_asset;
  n := coalesce(array_length(ts, 1), 0); nd := coalesce(array_length(dts, 1), 0);
  for i in greatest(p_look, 50) + 15 .. n loop
    hi := h[i - p_look]; lo := l[i - p_look];
    for j in i - p_look + 1 .. i - 1 loop if h[j] > hi then hi := h[j]; end if; if l[j] < lo then lo := l[j]; end if; end loop;
    continue when not (c[i] > hi or c[i] < lo);
    -- daily closes strictly before the signal bar's UTC day
    while di < nd and dts[di + 1] < date_trunc('day', ts[i]) loop di := di + 1; end loop;
    continue when di < 50;
    s20 := 0; s50 := 0; atr := 0;
    for j in di - 49 .. di loop s50 := s50 + dc[j]; if j > di - 20 then s20 := s20 + dc[j]; end if; end loop;
    s20 := s20 / 20; s50 := s50 / 50;
    for j in i - 14 .. i - 1 loop atr := atr + (h[j] - l[j]); end loop; atr := atr / 14;
    if c[i] > hi and s20 > s50 and i - last_l >= cool then
      last_l := i; st := c[i] - p_atr * atr; u := c[i] - st;
      if u / c[i] between 0.0025 and 0.08 then
        insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
        values (p_run, p_key, p_asset, p_tf, 'long', ts[i], c[i], st, c[i] + 2 * u, 1, p_hold); added := added + 1;
      end if;
    end if;
    if c[i] < lo and s20 < s50 and i - last_s >= cool then
      last_s := i; st := c[i] + p_atr * atr; u := st - c[i];
      if u / c[i] between 0.0025 and 0.08 then
        insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
        values (p_run, p_key, p_asset, p_tf, 'short', ts[i], c[i], st, c[i] - 2 * u, 1, p_hold); added := added + 1;
      end if;
    end if;
  end loop;
  return added;
end $$;

-- Ladder (ladder_4h): limit at the 4H swing high/low confirmed 3 bars later, with price vs the 200-bar average;
-- longs only on BTC/ETH/SOL/HYPE; stop p_stop_atr x mean range of the last 14 bars; TP 2R; valid 30 bars (120h); hold 300 bars.
-- p_depth moves the entry toward price by that share of the stop distance (0 = live rule).
create or replace function public.lab_rt_gen_ladder(p_run text, p_key text, p_asset text, p_stop_atr numeric default 3, p_depth numeric default 0,
  p_longs boolean default null)
returns int language plpgsql security definer set search_path to 'public' as $$
declare ts timestamptz[]; h numeric[]; l numeric[]; c numeric[]; n int; i int; k int; m int; added int := 0;
  ismax boolean; ismin boolean; atr numeric; sma numeric; lv numeric; en numeric; st numeric; u numeric;
  v_longs boolean := coalesce(p_longs, p_asset in ('BTC','ETH','SOL','HYPE'));
begin
  select array_agg(x.ts order by x.ts), array_agg(x.h order by x.ts), array_agg(x.l order by x.ts), array_agg(x.c order by x.ts)
    into ts, h, l, c from lab_rt_bars(p_asset, '4h') x;
  n := coalesce(array_length(ts, 1), 0);
  for k in 204 .. n loop
    i := k - 3; ismax := true; ismin := true;
    for m in i - 3 .. i + 3 loop
      if m <> i and h[m] >= h[i] then ismax := false; end if;
      if m <> i and l[m] <= l[i] then ismin := false; end if;
    end loop;
    continue when not ismax and not ismin;
    select avg(h[q] - l[q]) into atr from generate_series(k - 13, k) q;
    select avg(c[q]) into sma from generate_series(k - 199, k) q;
    if ismin and v_longs and c[k] > l[i] and c[k] > sma then
      lv := l[i]; st := lv - p_stop_atr * atr; en := lv + p_depth * (lv - st); u := en - st;
      if c[k] > en and u / en between 0.0025 and 0.08 then
        insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
        values (p_run, p_key, p_asset, '4h', 'long', ts[k], en, st, en + 2 * u, 30, 300); added := added + 1;
      end if;
    end if;
    if ismax and c[k] < h[i] and c[k] < sma then
      lv := h[i]; st := lv + p_stop_atr * atr; en := lv - p_depth * (st - lv); u := st - en;
      if c[k] < en and u / en between 0.0025 and 0.08 then
        insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
        values (p_run, p_key, p_asset, '4h', 'short', ts[k], en, st, en - 2 * u, 30, 300); added := added + 1;
      end if;
    end if;
  end loop;
  return added;
end $$;

-- Random baseline: one random bar per real signal (same coin, timeframe, side, entry type, stop distance in %, 2R, same validity and hold).
-- An edge has to beat this, not just be above zero.
create or replace function public.lab_rt_gen_random(p_src text, p_dst text, p_seed double precision default 0.42)
returns int language plpgsql security definer set search_path to 'public' as $$
declare s record; b record; n int := 0; pct numeric; lim boolean; t0 timestamptz; t1 timestamptz;
begin
  perform setseed(p_seed);
  select min(placed_at), max(placed_at) into t0, t1 from lab_rt_signals where run_key = p_src;
  for s in select * from lab_rt_signals where run_key = p_src order by id loop
    select x.ts, x.c into b from lab_rt_bars(s.asset, s.tf) x where x.ts between t0 and t1 order by random() limit 1;
    continue when b.ts is null;
    pct := abs(s.entry - s.stop) / s.entry;
    -- limit signals (valid > 1 bar) are re-placed the same distance away from the random bar's close
    lim := s.valid_bars > 1;
    insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
    select p_dst, s.strategy_key || ':random', s.asset, s.tf, s.side, b.ts, e, e - d * pct * e, e + d * 2 * pct * e, s.valid_bars, s.hold_bars
      from (select case when s.side = 'long' then 1 else -1 end d) dd,
           lateral (select case when lim then b.c * (1 - dd.d * pct * 0.5) else b.c end e) ee;
    n := n + 1;
  end loop;
  return n;
end $$;

-- 5) Fill-realistic simulator. Bars after the signal bar, same timeframe.
-- Limit fills only when price trades THROUGH the entry by p_through. Target before fill = ran_away (0R, counted per setup).
-- A bar that touches both stop and target counts as the stop. A fill bar that also touches the stop is a loss.
-- Costs: maker 0.02% on entry and target, taker 0.06% + 0.05% slippage on stops and time exits.
create or replace function public.lab_rt_sim(p_run text, p_through numeric default 0.0005)
returns int language plpgsql security definer set search_path to 'public' as $$
declare s record; b record; k int; v_fill boolean; v_out text; v_fill_at timestamptz; v_exit_at timestamptz; v_r numeric; v_mfe numeric;
  d int; u numeric; v_cost numeric; v_hold int; n int := 0;
begin
  for s in select * from lab_rt_signals where run_key = p_run and outcome is null loop
    d := case when s.side = 'long' then 1 else -1 end; u := abs(s.entry - s.stop);
    v_fill := false; v_out := null; v_fill_at := null; v_exit_at := null; v_r := null; v_mfe := 0; k := 0; v_hold := 0;
    for b in select x.* from lab_rt_bars(s.asset, s.tf) x where x.ts > s.placed_at order by x.ts limit s.valid_bars + s.hold_bars + 1 loop
      k := k + 1;
      if not v_fill then
        if k > s.valid_bars then v_out := 'expired'; exit; end if;
        if (d = 1 and b.l <= s.entry * (1 - p_through)) or (d = -1 and b.h >= s.entry * (1 + p_through)) then
          v_fill := true; v_fill_at := b.ts;
          if (d = 1 and b.l <= s.stop) or (d = -1 and b.h >= s.stop) then v_out := 'stop'; v_r := -1; v_exit_at := b.ts; exit; end if;
          continue;
        end if;
        if (d = 1 and b.h >= s.tp) or (d = -1 and b.l <= s.tp) then v_out := 'ran_away'; exit; end if;
      else
        v_hold := v_hold + 1;
        v_mfe := greatest(v_mfe, (case when d = 1 then b.h - s.entry else s.entry - b.l end) / u);
        if (d = 1 and b.l <= s.stop) or (d = -1 and b.h >= s.stop) then v_out := 'stop'; v_r := -1; v_exit_at := b.ts; exit; end if;
        if (d = 1 and b.h >= s.tp) or (d = -1 and b.l <= s.tp) then v_out := 'target'; v_r := abs(s.tp - s.entry) / u; v_exit_at := b.ts; exit; end if;
        if v_hold >= s.hold_bars then v_out := 'timeout'; v_r := d * (b.c - s.entry) / u; v_exit_at := b.ts; exit; end if;
      end if;
    end loop;
    continue when v_out is null;   -- not enough bars yet: leave open
    v_cost := case when v_out = 'target' then 0.0004 when v_out in ('stop','timeout') then 0.0002 + 0.0011 else 0 end;
    update lab_rt_signals set outcome = v_out, fill_at = v_fill_at, exit_at = v_exit_at, r_gross = round(v_r, 3),
      r_net = case when v_r is not null then round(v_r - v_cost * s.entry / u, 3) end, mfe_r = round(v_mfe, 2),
      regime_trend = g.trend, regime_vol = g.vol
      from (select trend, vol from lab_regime where day = (s.placed_at + case when s.tf = '1d' then interval '1 day' else interval '4 hours' end)::date) g
     where id = s.id;
    if not found then update lab_rt_signals set outcome = v_out, fill_at = v_fill_at, exit_at = v_exit_at, r_gross = round(v_r, 3),
      r_net = case when v_r is not null then round(v_r - v_cost * s.entry / u, 3) end, mfe_r = round(v_mfe, 2) where id = s.id; end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- 6) The gate. One standard for every strategy before it can be proposed for live.
-- p_oos_before: trades placed before this time were never seen when the strategy was tuned (true out-of-sample).
-- p_trials: how many variants of this family were tried (multiple-testing haircut on the t-stat: sqrt(2 ln N), min 1.65).
create or replace function public.lab_gate(p_run text, p_baseline text, p_oos_before timestamptz, p_trials int default 1)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v jsonb; a record; o record; bl record; boot5 numeric; folds jsonb; fpos int; fn int; regimes jsonb; t_req numeric; reasons text[] := '{}';
  verdict text; arr numeric[]; nn int; worst numeric; best record;
begin
  select count(*) setups, count(r_net) n, avg(r_net) m, stddev_samp(r_net) sd, sum(coalesce(r_net, 0)) / nullif(count(*), 0) per_setup,
         count(*) filter (where outcome = 'ran_away') ran_away, count(*) filter (where outcome = 'expired') expired,
         sum(r_net) total, min(placed_at) t0, max(placed_at) t1, avg(mfe_r) filter (where outcome = 'target') mfe_win
    into a from lab_rt_signals where run_key = p_run and outcome is not null;
  select count(r_net) n, avg(r_net) m, sum(coalesce(r_net,0)) / nullif(count(*),0) per_setup into o
    from lab_rt_signals where run_key = p_run and outcome is not null and placed_at < p_oos_before;
  select count(r_net) n, avg(r_net) m, sum(coalesce(r_net,0)) / nullif(count(*),0) per_setup into bl
    from lab_rt_signals where run_key = p_baseline and outcome is not null;
  select array_agg(r_net) into arr from lab_rt_signals where run_key = p_run and r_net is not null;
  nn := coalesce(array_length(arr, 1), 0);
  if nn >= 10 then
    select percentile_cont(0.05) within group (order by bm) into boot5
      from (select b, avg(arr[1 + floor(random() * nn)::int]) bm from generate_series(1, 1000) b, generate_series(1, nn) k group by b) z;
  end if;
  select jsonb_agg(jsonb_build_object('fold', f, 'from', f0::date, 'n', fnn, 'avg_r', round(fm, 3)) order by f), count(*) filter (where fm > 0), count(*)
    into folds, fpos, fn
    from (select f, min(placed_at) f0, count(*) fnn, avg(r_net) fm from (select placed_at, r_net, ntile(6) over (order by placed_at) f
            from lab_rt_signals where run_key = p_run and r_net is not null) x group by f) y;
  select jsonb_object_agg(coalesce(regime_trend, 'n/a'), jsonb_build_object('n', rn, 'avg_r', round(rm, 3), 'per_setup', round(rps, 3))), min(rm) filter (where rn >= 20)
    into regimes, worst
    from (select regime_trend, count(r_net) rn, avg(r_net) rm, sum(coalesce(r_net,0)) / nullif(count(*),0) rps
            from lab_rt_signals where run_key = p_run and outcome is not null group by 1) r;
  select regime_trend, count(r_net) rn, avg(r_net) rm, avg(r_net) / nullif(stddev_samp(r_net) / sqrt(count(r_net)::numeric), 0) rt into best
    from lab_rt_signals where run_key = p_run and r_net is not null and regime_trend is not null group by 1 having count(r_net) >= 30 order by avg(r_net) desc limit 1;
  t_req := greatest(1.65, sqrt(2 * ln(greatest(p_trials, 1)::numeric)));

  if coalesce(a.n, 0) < 60 then reasons := reasons || format('only %s filled trades (need 60)', coalesce(a.n, 0)); end if;
  if coalesce(o.n, 0) < 30 then reasons := reasons || format('only %s out-of-sample trades (need 30)', coalesce(o.n, 0));
  elsif o.m <= 0 then reasons := reasons || format('out-of-sample average %sR', round(o.m, 3)); end if;
  if coalesce(boot5, -1) <= 0 then reasons := reasons || format('bootstrap 5th percentile %sR (needs > 0)', round(boot5, 3)); end if;
  if a.n >= 2 and coalesce(a.m / nullif(a.sd / sqrt(a.n::numeric), 0), 0) < t_req then
    reasons := reasons || format('t-stat %s below %s required after %s variants', round(a.m / nullif(a.sd / sqrt(a.n::numeric), 0), 2), round(t_req, 2), p_trials); end if;
  if coalesce(fpos, 0) < 4 then reasons := reasons || format('positive in %s of %s time folds (need 4)', coalesce(fpos, 0), coalesce(fn, 0)); end if;
  if bl.m is not null and coalesce(a.per_setup, 0) < coalesce(bl.per_setup, 0) + 0.05 then
    reasons := reasons || format('does not beat random entries by 0.05R per setup (%s vs %s)', round(a.per_setup, 3), round(bl.per_setup, 3)); end if;
  if worst is not null and worst < -0.15 then reasons := reasons || format('loses %sR a trade in its worst regime', round(worst, 3)); end if;

  verdict := case when cardinality(reasons) = 0 then 'pass'
                  when best.rn >= 30 and best.rm > 0.15 and best.rt >= t_req then 'regime_only'
                  else 'fail' end;
  v := jsonb_build_object('verdict', verdict, 'reasons', to_jsonb(reasons),
    'setups', a.setups, 'filled', a.n, 'ran_away', a.ran_away, 'expired', a.expired,
    'avg_r', round(a.m, 3), 'r_per_setup', round(a.per_setup, 3), 'total_r', round(a.total, 1), 't_stat', round(a.m / nullif(a.sd / sqrt(nullif(a.n, 0)::numeric), 0), 2),
    't_required', round(t_req, 2), 'trials', p_trials, 'boot5_r', round(boot5, 3), 'avg_mfe_winners', round(a.mfe_win, 2),
    'oos', jsonb_build_object('before', p_oos_before::date, 'n', o.n, 'avg_r', round(o.m, 3), 'r_per_setup', round(o.per_setup, 3)),
    'baseline', jsonb_build_object('n', bl.n, 'avg_r', round(bl.m, 3), 'r_per_setup', round(bl.per_setup, 3)),
    'folds', folds, 'folds_positive', fpos, 'regimes', regimes,
    'best_regime', case when best.regime_trend is not null then jsonb_build_object('trend', best.regime_trend, 'n', best.rn, 'avg_r', round(best.rm, 3), 't', round(best.rt, 2)) end,
    'from', a.t0::date, 'to', a.t1::date);
  update lab_rt_trials set verdict = v where run_key = p_run;
  return v;
end $$;

revoke all on function public.lab_bars_1d_refresh(), public.lab_regime_refresh(), public.lab_rt_run(text, text, text, jsonb, boolean),
  public.lab_rt_bars(text, text), public.lab_rt_gen_bo(text, text, text, text, int, numeric, int),
  public.lab_rt_gen_ladder(text, text, text, numeric, numeric, boolean), public.lab_rt_gen_random(text, text, double precision),
  public.lab_rt_sim(text, numeric), public.lab_gate(text, text, timestamptz, int) from public, anon, authenticated;
