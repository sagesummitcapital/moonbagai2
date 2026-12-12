-- Lab only (2026-12-12): 4-year re-test generators for the retired sweep and pullback families, so their
-- scoped versions (one side, one market) can be judged with the same gate as the live winners (lab_gate).
-- Same rules as the live scanners mb_ps_scan_dev (Monday range sweep, prior-day sweep) and
-- mb_ps_scan_trend (4H trend pullback): entry at the signal close, stop 0.1 ATR past the wick, 2R target.
-- Nothing here touches live strategies, signals or sizing.

create or replace function public.lab_rt_gen_sweep(p_run text, p_key text, p_asset text, p_kind text, p_hold int)
returns int language plpgsql security definer set search_path = public as $$
declare ts timestamptz[]; h numeric[]; l numeric[]; c numeric[]; n int; i int; j int; atr numeric; u numeric; st numeric;
  wk timestamptz; dy timestamptz; cur_wk timestamptz; mh numeric; ml numeric; cur_dy timestamptz; dh numeric; dl numeric; pdh numeric; pdl numeric;
  done_l timestamptz; done_s timestamptz; added int := 0;
begin
  select array_agg(x.ts order by x.ts), array_agg(x.h order by x.ts), array_agg(x.l order by x.ts), array_agg(x.c order by x.ts)
    into ts, h, l, c from lab_rt_bars(p_asset, '4h') x;
  n := coalesce(array_length(ts, 1), 0);
  for i in 1 .. n loop
    wk := date_trunc('week', ts[i] at time zone 'utc'); dy := date_trunc('day', ts[i] at time zone 'utc');
    -- roll the Monday range and the day range forward (built only from bars before or at i, used only after they close)
    if cur_wk is distinct from wk then cur_wk := wk; mh := null; ml := null; if p_kind = 'monday' then done_l := null; done_s := null; end if; end if;
    if cur_dy is distinct from dy then
      pdh := dh; pdl := dl; dh := null; dl := null; cur_dy := dy; if p_kind = 'pd' then done_l := null; done_s := null; end if;
    end if;
    if i > 15 then
      atr := 0; for j in i - 14 .. i - 1 loop atr := atr + (h[j] - l[j]); end loop; atr := atr / 14;
      if p_kind = 'monday' and dy > wk and ml is not null then
        if l[i] < ml and c[i] > ml and done_l is null then
          done_l := ts[i]; st := l[i] - 0.1 * atr; u := c[i] - st;
          if u / c[i] between 0.0025 and 0.08 then
            insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
            values (p_run, p_key, p_asset, '4h', 'long', ts[i], c[i], st, c[i] + 2 * u, 1, p_hold); added := added + 1;
          end if;
        end if;
        if h[i] > mh and c[i] < mh and done_s is null then
          done_s := ts[i]; st := h[i] + 0.1 * atr; u := st - c[i];
          if u / c[i] between 0.0025 and 0.08 then
            insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
            values (p_run, p_key, p_asset, '4h', 'short', ts[i], c[i], st, c[i] - 2 * u, 1, p_hold); added := added + 1;
          end if;
        end if;
      elsif p_kind = 'pd' and pdl is not null then
        if l[i] < pdl and c[i] > pdl and done_l is null then
          done_l := ts[i]; st := l[i] - 0.1 * atr; u := c[i] - st;
          if u / c[i] between 0.0025 and 0.08 then
            insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
            values (p_run, p_key, p_asset, '4h', 'long', ts[i], c[i], st, c[i] + 2 * u, 1, p_hold); added := added + 1;
          end if;
        end if;
        if h[i] > pdh and c[i] < pdh and done_s is null then
          done_s := ts[i]; st := h[i] + 0.1 * atr; u := st - c[i];
          if u / c[i] between 0.0025 and 0.08 then
            insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
            values (p_run, p_key, p_asset, '4h', 'short', ts[i], c[i], st, c[i] - 2 * u, 1, p_hold); added := added + 1;
          end if;
        end if;
      end if;
    end if;
    -- this bar now belongs to the running ranges
    if dy = wk then mh := greatest(coalesce(mh, h[i]), h[i]); ml := least(coalesce(ml, l[i]), l[i]); end if;
    dh := greatest(coalesce(dh, h[i]), h[i]); dl := least(coalesce(dl, l[i]), l[i]);
  end loop;
  return added;
end $$;

create or replace function public.lab_rt_gen_pullback(p_run text, p_key text, p_asset text, p_hold int)
returns int language plpgsql security definer set search_path = public as $$
declare ts timestamptz[]; o numeric[]; h numeric[]; l numeric[]; c numeric[]; n int; i int; j int; atr numeric; u numeric; st numeric;
  e20 numeric; e50 numeric; e200 numeric; a20 numeric := 2.0/21; a50 numeric := 2.0/51; a200 numeric := 2.0/201;
  last_l int := -999; last_s int := -999; added int := 0;
begin
  select array_agg(x.ts order by x.ts), array_agg(x.o order by x.ts), array_agg(x.h order by x.ts), array_agg(x.l order by x.ts), array_agg(x.c order by x.ts)
    into ts, o, h, l, c from lab_rt_bars(p_asset, '4h') x;
  n := coalesce(array_length(ts, 1), 0);
  if n < 220 then return 0; end if;
  e20 := c[1]; e50 := c[1]; e200 := c[1];
  for i in 1 .. n loop
    e20 := c[i] * a20 + e20 * (1 - a20); e50 := c[i] * a50 + e50 * (1 - a50); e200 := c[i] * a200 + e200 * (1 - a200);
    continue when i < 210;
    atr := 0; for j in i - 14 .. i - 1 loop atr := atr + (h[j] - l[j]); end loop; atr := atr / 14;
    if e20 > e50 and e50 > e200 and l[i] <= e20 and c[i] > e20 and c[i] > o[i] and i - last_l >= 12 then
      last_l := i; st := least(l[i], l[i-1], l[i-2]) - 0.1 * atr; u := c[i] - st;
      if u / c[i] between 0.0025 and 0.08 then
        insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
        values (p_run, p_key, p_asset, '4h', 'long', ts[i], c[i], st, c[i] + 2 * u, 1, p_hold); added := added + 1;
      end if;
    end if;
    if e20 < e50 and e50 < e200 and h[i] >= e20 and c[i] < e20 and c[i] < o[i] and i - last_s >= 12 then
      last_s := i; st := greatest(h[i], h[i-1], h[i-2]) + 0.1 * atr; u := st - c[i];
      if u / c[i] between 0.0025 and 0.08 then
        insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
        values (p_run, p_key, p_asset, '4h', 'short', ts[i], c[i], st, c[i] - 2 * u, 1, p_hold); added := added + 1;
      end if;
    end if;
  end loop;
  return added;
end $$;

revoke all on function public.lab_rt_gen_sweep(text, text, text, text, int) from public, anon, authenticated;
revoke all on function public.lab_rt_gen_pullback(text, text, text, int) from public, anon, authenticated;
