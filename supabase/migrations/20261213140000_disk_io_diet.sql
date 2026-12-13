-- Disk IO diet (2026-12-13). Supabase warned the project is burning its Disk IO budget.
-- pg_stat_statements since 2026-10-16 showed where the writes come from:
--   lev_candle_sync()  65.6 GB WAL, 9.9M dirtied blocks (candles: 165M updates on 282k rows)
--   liq_refresh()       9.9 GB WAL (liq_snap: 25.9M updates on 125k rows)
--   everything else     < 5 GB each
-- Both jobs re-wrote rows that had not changed. This keeps their output identical but
-- only writes what is new or different.

-- 1) Candle sync every 5 min: fetch only the recent bars when the feed is fresh,
--    and skip rows whose OHLCV did not change.
create or replace function public.lev_candle_sync(p_assets text[] default null::text[])
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  v_a text; v_tf text; v_bar text; resp record; body jsonb; r jsonb; n integer; total integer := 0; v_last timestamptz; errs jsonb := '[]'::jsonb;
  v_prev timestamptz; v_limit int;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '8');
  for v_a in select x from unnest(coalesce(p_assets,
      (select array_agg(distinct u.asset) from (select lu.asset from public.lev_universe lu union select unnest(array['BTC','ETH','SOL'])) u))) x
  loop
    foreach v_tf in array array['15m','1h','4h'] loop
      v_bar := case v_tf when '15m' then '15m' when '1h' then '1H' else '4H' end;
      begin
        -- Fresh feed (last good bar within 6h): a few bars cover any gap. Otherwise backfill as before.
        select df.last_bar into v_prev from public.data_feed df where df.feed = 'blofin' and df.asset = v_a and df.tf = v_tf;
        v_limit := case
          when v_prev is not null and v_prev > now() - interval '6 hours'
            then case v_tf when '15m' then 30 when '1h' then 10 else 4 end
          else case v_tf when '4h' then 300 else 100 end end;
        perform pg_sleep(0.12);  -- smaller pulls finish faster; stay under BloFin's rate limit (429s seen without this)
        select * into resp from extensions.http_get(format('https://openapi.blofin.com/api/v1/market/candles?instId=%s-USDT&bar=%s&limit=%s', v_a, v_bar, v_limit));
        if resp.status <> 200 then raise exception 'http %', resp.status; end if;
        body := resp.content::jsonb;
        if body->>'code' <> '0' then raise exception 'blofin %', body->>'msg'; end if;
        n := 0; v_last := null;
        for r in select * from jsonb_array_elements(body->'data') loop
          continue when r->>8 <> '1';
          insert into public.candles as cd (asset, tf, ts, o, h, l, c, v)
          values (v_a, v_tf, to_timestamp((r->>0)::bigint / 1000.0), (r->>1)::numeric, (r->>2)::numeric, (r->>3)::numeric, (r->>4)::numeric, (r->>6)::numeric)
          on conflict (asset, tf, ts) do update set o = excluded.o, h = excluded.h, l = excluded.l, c = excluded.c, v = excluded.v
            where (cd.o, cd.h, cd.l, cd.c, cd.v) is distinct from (excluded.o, excluded.h, excluded.l, excluded.c, excluded.v);
          n := n + 1;
          v_last := greatest(v_last, to_timestamp((r->>0)::bigint / 1000.0));
        end loop;
        total := total + n;
        insert into public.data_feed as df (feed, asset, tf, last_bar, fetched_at, ok, error) values ('blofin', v_a, v_tf, coalesce(v_last, v_prev), now(), true, null)
        on conflict (feed, asset, tf) do update set last_bar = greatest(df.last_bar, excluded.last_bar), fetched_at = excluded.fetched_at, ok = true, error = null;
      exception when others then
        errs := errs || jsonb_build_object('asset', v_a, 'tf', v_tf, 'error', sqlerrm);
        insert into public.data_feed as df (feed, asset, tf, fetched_at, ok, error) values ('blofin', v_a, v_tf, now(), false, sqlerrm)
        on conflict (feed, asset, tf) do update set fetched_at = excluded.fetched_at, ok = false, error = excluded.error;
      end;
    end loop;
  end loop;
  return jsonb_build_object('bars', total, 'errors', errs, 'at', now());
end $function$;

-- 2) Liquidity map: the hourly job rebuilt and re-wrote 30 days of snapshots every hour.
--    The 30-day window is still replayed (same state), but only snapshots from p_write_from on are written.
drop function if exists public.liq_build(text, timestamptz, timestamptz, integer);
create or replace function public.liq_build(p_asset text, p_from timestamptz default null, p_to timestamptz default now(),
  p_warmup_h integer default 168, p_write_from timestamptz default null)
 returns integer
 language plpgsql
as $function$
declare
  a text := upper(p_asset);
  b record; d float8; p float8; f float8; n int := 0; k int := 0; i int; j int;
  levs float8[] := array[10,25,50,100]; wts float8[] := array[0.25,0.30,0.30,0.15];
  sd text[] := '{}'; lv float8[] := '{}'; us float8[] := '{}';
  sd2 text[]; lv2 float8[]; us2 float8[];
  t0 timestamptz;
begin
  select coalesce(p_from, min(ts)) into t0 from public.liq_oi where asset = a;
  for b in
    select c.ts, c.h::float8 h, c.l::float8 l, c.c::float8 c, o0.oi_usd::float8 oi0, o1.oi_usd::float8 oi1
    from public.candles c
    join public.liq_oi o0 on o0.asset = a and o0.ts = c.ts
    join public.liq_oi o1 on o1.asset = a and o1.ts = c.ts + interval '1 hour'
    where c.asset = a and c.tf = '1h' and c.ts >= t0 and c.ts <= p_to
    order by c.ts
  loop
    k := k + 1;
    d := b.oi1 - b.oi0;
    f := case when d < 0 and b.oi0 > 0 then greatest(0, 1 + d / b.oi0) else 1 end;
    for i in 1 .. coalesce(array_length(lv, 1), 0) loop
      if us[i] > 0 then
        if (sd[i] = 'L' and lv[i] >= b.l) or (sd[i] = 'S' and lv[i] <= b.h) then us[i] := 0; else us[i] := us[i] * f; end if;
      end if;
    end loop;
    if d > 0 then
      p := (b.h + b.l + b.c) / 3;
      for j in 1..4 loop
        sd := sd || 'L'::text; lv := lv || (p * (1 - 1 / levs[j] + 0.005)); us := us || (d * 0.5 * wts[j]);
        sd := sd || 'S'::text; lv := lv || (p * (1 + 1 / levs[j] - 0.005)); us := us || (d * 0.5 * wts[j]);
      end loop;
    end if;
    if k % 24 = 0 then
      sd2 := '{}'; lv2 := '{}'; us2 := '{}';
      for i in 1 .. coalesce(array_length(lv, 1), 0) loop
        if us[i] > 1 then sd2 := sd2 || sd[i]; lv2 := lv2 || lv[i]; us2 := us2 || us[i]; end if;
      end loop;
      sd := sd2; lv := lv2; us := us2;
    end if;
    if k > p_warmup_h and (p_write_from is null or b.ts + interval '1 hour' >= p_write_from) then
      insert into public.liq_snap as ls (asset, ts, price, side, rnk, level, usd, pct_away)
      select a, b.ts + interval '1 hour', b.c, side, rn, lvl, usd, round((abs(lvl - b.c) / b.c * 100)::numeric, 3) from (
        select side, lvl, usd, row_number() over (partition by side order by usd desc) rn from (
          select case when s.sd = 'S' then 'above' else 'below' end side,
                 round((sum(s.lv * s.us) / nullif(sum(s.us), 0))::numeric, 8) lvl, sum(s.us)::numeric usd
          from unnest(sd, lv, us) s(sd, lv, us)
          where s.us > 0 and abs(s.lv - b.c) / b.c <= 0.08 and ((s.sd = 'S' and s.lv > b.c) or (s.sd = 'L' and s.lv < b.c))
          group by s.sd, round(s.lv / (b.c * 0.0025))
        ) g
      ) x where rn <= 6
      on conflict (asset, ts, side, rnk) do update set price = excluded.price, level = excluded.level, usd = excluded.usd, pct_away = excluded.pct_away
        where (ls.price, ls.level, ls.usd, ls.pct_away) is distinct from (excluded.price, excluded.level, excluded.usd, excluded.pct_away);
      n := n + 1;
    end if;
  end loop;
  return n;
end $function$;

create or replace function public.liq_refresh()
 returns jsonb
 language plpgsql
as $function$
declare a text; out jsonb := '{}';
begin
  foreach a in array array['BTC','ETH','SOL'] loop
    begin
      perform public.liq_oi_sync(a, 1, null::timestamptz);
      -- replay 30 days for state, write only the last 6 hours (covers a missed run or two)
      out := out || jsonb_build_object(a, public.liq_build(a, now() - interval '30 days', now(), 168, now() - interval '6 hours'));
    exception when others then out := out || jsonb_build_object(a, sqlerrm);
    end;
  end loop;
  return out;
end $function$;

-- 3) OI history: same skip-unchanged rule on both overloads.
create or replace function public.liq_oi_sync(p_asset text, p_pages integer default 2, p_end timestamptz default null)
 returns integer
 language plpgsql
as $function$
declare e bigint := (extract(epoch from p_end) * 1000)::bigint; r jsonb; n int := 0; k int; i int;
begin
  for k in 1..p_pages loop
    if k > 1 then perform pg_sleep(0.6); end if;
    select content::jsonb into r from http_get('https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history?instId='
      || upper(p_asset) || '-USDT-SWAP&period=1H&limit=100' || coalesce('&end=' || e, ''));
    exit when r is null or r->>'code' <> '0' or jsonb_array_length(r->'data') = 0;
    for i in 0 .. jsonb_array_length(r->'data') - 1 loop
      insert into public.liq_oi as lo (asset, ts, oi_usd, oi_ccy)
      values (upper(p_asset), to_timestamp((r->'data'->i->>0)::bigint / 1000), (r->'data'->i->>3)::numeric, (r->'data'->i->>2)::numeric)
      on conflict (asset, ts) do update set oi_usd = excluded.oi_usd, oi_ccy = excluded.oi_ccy
        where (lo.oi_usd, lo.oi_ccy) is distinct from (excluded.oi_usd, excluded.oi_ccy);
      n := n + 1;
    end loop;
    e := (r->'data'->-1->>0)::bigint;
    exit when jsonb_array_length(r->'data') < 100;
  end loop;
  return n;
end $function$;

-- 4) pg_cron history grows forever (33k rows since October) and is scanned by the watchdog. Keep 7 days.
select cron.schedule('cron_history_trim', '23 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
