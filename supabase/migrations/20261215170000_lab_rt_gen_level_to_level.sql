-- Lab only: level-to-level generator (Stavros 2026-12-15: "if price loses a level, it falls to the next level;
-- if it starts pumping, it goes up to the next level above").
-- Levels are the ones mb_levels shows (prior day h/l, weekly open, prior week h/l, Monday h/l, monthly open,
-- prior month open, 5-day range), rebuilt point-in-time from lab_bars_1d: a 4h bar only sees days that closed
-- before its own UTC day, plus opens already printed.
-- Signal: a 4h bar closes through a level by 0.1 x ATR (prior close on the other side). Short when it loses one,
-- long when it reclaims one. Entry = limit at the signal close, valid 1 bar (same as the breakout generator).
-- Stop = the broken level -/+ p_stop_atr x mean range of the prior 14 bars. Target = the next level beyond the close
-- (at least 0.3 ATR away). Only setups with target >= 1R; stop 0.25%..8% of price; one signal per side per 3 bars; hold 30 bars.
create or replace function public.lab_rt_gen_lvl2lvl(p_run text, p_key text, p_asset text, p_side text, p_stop_atr numeric default 1.5)
returns int language plpgsql security definer set search_path to 'public' as $$
declare ts timestamptz[]; h numeric[]; l numeric[]; c numeric[]; lv jsonb[];
  n int; i int; j int; d int := case when p_side = 'long' then 1 else -1 end; atr numeric; k text; v numeric;
  brk numeric; nxt numeric; st numeric; u numeric; last_i int := -99; added int := 0;
begin
  with dd as (
    select x.ts::date as dday, x.o as dop, x.h as dhi, x.l as dlo, date_trunc('week', x.ts)::date as wk, date_trunc('month', x.ts)::date as mon
      from lab_bars_1d x where x.asset = p_asset),
  w as (
    select dd.*, lag(dd.dday) over o as pday, lag(dd.dhi) over o as pdh, lag(dd.dlo) over o as pdl,
           max(dd.dhi) over (order by dd.dday rows between 5 preceding and 1 preceding) as res,
           min(dd.dlo) over (order by dd.dday rows between 5 preceding and 1 preceding) as sup,
           count(*) over (order by dd.dday rows between 5 preceding and 1 preceding) as nprior
      from dd window o as (order by dd.dday)),
  wa as (
    select dd.wk, max(dd.dhi) as wh, min(dd.dlo) as wl, max(dd.dop) filter (where dd.dday = dd.wk) as wop,
           max(dd.dhi) filter (where dd.dday = dd.wk) as mh, max(dd.dlo) filter (where dd.dday = dd.wk) as ml
      from dd group by dd.wk),
  ma as (select dd.mon, max(dd.dop) filter (where dd.dday = dd.mon) as mop from dd group by dd.mon),
  lvd as (
    select w.dday, jsonb_strip_nulls(jsonb_build_object(
      'pdh', w.pdh, 'pdl', w.pdl, 'res', w.res, 'sup', w.sup, 'wo', cw.wop, 'pwh', pw.wh, 'pwl', pw.wl,
      'mon_h', case when w.dday > w.wk then cw.mh end, 'mon_l', case when w.dday > w.wk then cw.ml end,
      'mo', cm.mop, 'pmo', pm.mop)) as lj
      from w left join wa cw on cw.wk = w.wk left join wa pw on pw.wk = w.wk - 7
             left join ma cm on cm.mon = w.mon left join ma pm on pm.mon = (w.mon - interval '1 month')::date
     where w.pday = w.dday - 1 and w.nprior = 5)
  select array_agg(b.ts order by b.ts), array_agg(b.h order by b.ts), array_agg(b.l order by b.ts), array_agg(b.c order by b.ts), array_agg(lvd.lj order by b.ts)
    into ts, h, l, c, lv
    from bt_candles b left join lvd on lvd.dday = (b.ts at time zone 'utc')::date
   where b.asset = p_asset and b.tf = '4h';
  n := coalesce(array_length(ts, 1), 0);
  for i in 20 .. n loop
    continue when lv[i] is null or i - last_i < 3;
    atr := 0; for j in i - 14 .. i - 1 loop atr := atr + (h[j] - l[j]); end loop; atr := atr / 14;
    -- the furthest level crossed in the move direction is the broken one
    brk := null;
    for k, v in select e.key, e.value::numeric from jsonb_each_text(lv[i]) e loop
      if (d = 1 and c[i - 1] < v and c[i] > v + 0.1 * atr) or (d = -1 and c[i - 1] > v and c[i] < v - 0.1 * atr) then
        if brk is null or d * (v - brk) > 0 then brk := v; end if;
      end if;
    end loop;
    continue when brk is null;
    select min(d * x.value::numeric) * d into nxt from jsonb_each_text(lv[i]) x where d * (x.value::numeric - c[i]) > 0.3 * atr;
    continue when nxt is null;
    st := brk - d * p_stop_atr * atr; u := d * (c[i] - st);
    continue when u <= 0 or u / c[i] not between 0.0025 and 0.08 or abs(nxt - c[i]) / u < 1;
    last_i := i;
    insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
    values (p_run, p_key, p_asset, '4h', p_side, ts[i], c[i], st, nxt, 1, 30);
    added := added + 1;
  end loop;
  return added;
end $$;

revoke all on function public.lab_rt_gen_lvl2lvl(text, text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.lab_rt_gen_lvl2lvl(text, text, text, text, numeric) to service_role;
