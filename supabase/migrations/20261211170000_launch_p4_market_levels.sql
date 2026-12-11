-- Paid-access launch, phase 4: gold and starter stock levels. docs/PRODUCT_LAUNCH_SPEC.md §6.
--
-- Deliberate difference from the spec's wording ("extend mb_levels_refresh"): mb_levels feeds the owner
-- desk (v_levels_board, mb_today), and hard rule 1 says the desk must not change. So gold and stocks get
-- their own table with the SAME shape (market_levels, like mb_levels) and their own refresh. The desk is
-- untouched; the member functions read both tables.
--
-- Same time-based levels as crypto: monthly open, prior month open/close, weekly open, prior week high/low,
-- Monday range, prior (trading) day high/low, plus a 5-day range.
-- Price sources (checked 2026-12-11):
--   Gold   XAU  BloFin XAU-USDT candles already in `candles` (15m/1h/4h/1d), same feed as crypto.
--   Stocks Yahoo Finance chart API via the existing mb_yahoo_fetch(), stored as YF:<symbol>, 1h and 1d.
--          Fetched for the starter list every hour; the hourly bar is the freshest price (up to ~1h old).

create table if not exists public.market_levels (like public.mb_levels including all);
alter table public.market_levels enable row level security;
revoke all on public.market_levels from anon, authenticated;
drop policy if exists service_role_all on public.market_levels;
create policy service_role_all on public.market_levels for all to service_role using (true) with check (true);

create or replace function public.mkt_levels_refresh() returns jsonb
language plpgsql set search_path = public as $$
declare
  v_now timestamptz := now();
  v_today date := (v_now at time zone 'utc')::date;
  v_month timestamptz := date_trunc('month', v_now at time zone 'utc') at time zone 'utc';
  v_pmonth timestamptz := (date_trunc('month', v_now at time zone 'utc') - interval '1 month') at time zone 'utc';
  v_week timestamptz := date_trunc('week', v_now at time zone 'utc') at time zone 'utc';
  r record; d text; b text; bmul numeric; v_n int := 0;
  v_mo numeric; v_pmo numeric; v_pmc numeric; v_wo numeric; v_pwh numeric; v_pwl numeric; v_mh numeric; v_ml numeric;
  v_pd date; v_pdh numeric; v_pdl numeric; v_pdc numeric; v_sup numeric; v_res numeric; v_atr numeric;
  v_last numeric; v_last_bar timestamptz; v_lv jsonb; v_trig jsonb;
begin
  for r in
    select * from (values
      ('XAU',  'Gold',   10, 1, 'BLOFIN:XAUUSDT.P', 'XAU',     '4h', '1d'),
      ('SPY',  'Stocks', 11, 1, 'AMEX:SPY',         'YF:SPY',  '1h', '1d'),
      ('QQQ',  'Stocks', 11, 2, 'NASDAQ:QQQ',       'YF:QQQ',  '1h', '1d'),
      ('GLD',  'Stocks', 11, 3, 'AMEX:GLD',         'YF:GLD',  '1h', '1d'),
      ('NVDA', 'Stocks', 11, 4, 'NASDAQ:NVDA',      'YF:NVDA', '1h', '1d'),
      ('TSLA', 'Stocks', 11, 5, 'NASDAQ:TSLA',      'YF:TSLA', '1h', '1d'),
      ('PLTR', 'Stocks', 11, 6, 'NASDAQ:PLTR',      'YF:PLTR', '1h', '1d'),
      ('AMZN', 'Stocks', 11, 7, 'NASDAQ:AMZN',      'YF:AMZN', '1h', '1d'),
      ('MSFT', 'Stocks', 11, 8, 'NASDAQ:MSFT',      'YF:MSFT', '1h', '1d'),
      ('GOOG', 'Stocks', 11, 9, 'NASDAQ:GOOG',      'YF:GOOG', '1h', '1d')
    ) t(asset, section, sec, pos, tv, src, bar_tf, day_tf)
  loop
    b := r.bar_tf; d := r.day_tf;
    continue when not exists (select 1 from candles where asset = r.src and tf = d and ts > v_now - interval '10 days');
    bmul := case when b = '1h' then 2 else 1 end;   -- 1h bars: double the average range to approximate a 4h ATR

    -- Daily candles drive the time-based levels (stock daily bars are stamped at the session open).
    select o into v_mo  from candles where asset = r.src and tf = d and ts >= v_month order by ts limit 1;
    select o into v_pmo from candles where asset = r.src and tf = d and ts >= v_pmonth and ts < v_month order by ts limit 1;
    select c into v_pmc from candles where asset = r.src and tf = d and ts >= v_pmonth and ts < v_month order by ts desc limit 1;
    select o into v_wo  from candles where asset = r.src and tf = d and ts >= v_week order by ts limit 1;
    select max(h), min(l) into v_pwh, v_pwl from candles where asset = r.src and tf = d and ts >= v_week - interval '7 days' and ts < v_week;
    -- Monday range: the first trading day of the week (Monday unless it was a holiday)
    select h, l into v_mh, v_ml from candles where asset = r.src and tf = d and ts >= v_week and ts < v_week + interval '7 days'
       and (v_now >= ts + interval '1 day' or r.section = 'Stocks' and v_now >= ts + interval '7 hours') order by ts limit 1;
    -- Prior trading day: the last daily bar that started before today (UTC)
    select (ts at time zone 'utc')::date, h, l, c into v_pd, v_pdh, v_pdl, v_pdc
      from candles where asset = r.src and tf = d and ts < v_today::timestamp at time zone 'utc' order by ts desc limit 1;
    -- 5-day range and ATR from the intraday bars
    select min(l), max(h) into v_sup, v_res from candles where asset = r.src and tf = d and ts >= v_now - interval '8 days' and ts < v_today::timestamp at time zone 'utc';
    select avg(h - l) * bmul into v_atr from (select h, l from candles where asset = r.src and tf = b order by ts desc limit 14) a;
    select c, ts into v_last, v_last_bar from candles where asset = r.src and tf = b order by ts desc limit 1;

    v_lv := jsonb_strip_nulls(jsonb_build_object('wo', v_wo, 'pwh', v_pwh, 'pwl', v_pwl, 'mo', v_mo, 'pmo', v_pmo,
      'pmc', case when v_pmc is not null and v_mo is not null and abs(v_pmc - v_mo) <= v_mo * 0.0005 then null else v_pmc end,
      'mon_h', v_mh, 'mon_l', v_ml, 'pdh', v_pdh, 'pdl', v_pdl, 'sup', v_sup, 'res', v_res, 'range_src', '5-day'));

    -- Trigger: the last intraday bar swept a level and closed back (same rule as crypto)
    v_trig := null;
    select jsonb_build_object('side', case when x.l < lv.px and x.c > lv.px then 'long' else 'short' end, 'level', lv.k, 'px', lv.px, 'bar', x.ts)
      into v_trig
      from (select * from candles where asset = r.src and tf = b order by ts desc limit 1) x,
           (select key k, value::numeric px from jsonb_each_text(v_lv - 'range_src' - 'pdh' - 'pdl' - 'pmo' - 'pmc' - 'pwh' - 'pwl')) lv
     where (x.l < lv.px and x.c > lv.px) or (x.h > lv.px and x.c < lv.px)
     order by abs(x.c - lv.px) limit 1;

    insert into market_levels (day, asset, section, sec, pos, tv_symbol, candle_asset, scale, levels, monday, day_close, last_close, last_bar, atr_4h, rsi_4h, trigger, changes, computed_at)
    values (v_today, r.asset, r.section, r.sec, r.pos, r.tv, r.src, 1, v_lv,
      jsonb_strip_nulls(jsonb_build_object('week', to_char(v_week at time zone 'utc', 'YYYY-MM-DD'), 'high', v_mh, 'low', v_ml)),
      v_pdc, v_last, v_last_bar, round(v_atr, 10), null, v_trig, '{}', v_now)
    on conflict (day, asset) do update set section = excluded.section, sec = excluded.sec, pos = excluded.pos, tv_symbol = excluded.tv_symbol,
      candle_asset = excluded.candle_asset, levels = excluded.levels, monday = excluded.monday, day_close = excluded.day_close,
      last_close = excluded.last_close, last_bar = excluded.last_bar, atr_4h = excluded.atr_4h, trigger = excluded.trigger, computed_at = excluded.computed_at;
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('assets', v_n, 'day', v_today);
end $$;

-- Member functions read market_levels too. Price: freshest 15m or 1h bar (stocks have no 15m feed).
create or replace function public.pub_asset_levels(p_asset text, p_at timestamptz, p_delayed boolean)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  r mb_levels;
  v_px numeric; v_px_at timestamptz; v_prev numeric;
  v_ladder jsonb; v_above jsonb; v_below jsonb; v_at text; v_status text;
begin
  select * into r from mb_levels l where l.asset = p_asset and l.computed_at <= p_at order by l.day desc, l.computed_at desc limit 1;
  if not found then
    select * into r from market_levels l where l.asset = p_asset and l.computed_at <= p_at order by l.day desc, l.computed_at desc limit 1;
    if not found then return null; end if;
  end if;

  -- Bar end = price time. Yahoo rows are stamped with the last trade time (the 4pm close print, or a
  -- snapshot of the running bar), so for YF: the stamp itself is the price time.
  select x.c * r.scale, x.ts + case when x.asset like 'YF:%' then interval '0' when x.tf = '15m' then interval '15 minutes' else interval '1 hour' end
    into v_px, v_px_at
    from candles x where x.asset = r.candle_asset and x.tf in ('15m', '1h') and x.ts <= p_at - case when x.asset like 'YF:%' then interval '0' else interval '15 minutes' end
   order by x.ts + case when x.asset like 'YF:%' then interval '0' when x.tf = '15m' then interval '15 minutes' else interval '1 hour' end desc, x.tf limit 1;
  if v_px is null then v_px := r.last_close; v_px_at := r.last_bar + interval '4 hours'; end if;
  -- Yahoo stamps the running hour bar with its last trade time, never report a time in the future
  if v_px_at > now() then v_px_at := now(); end if;

  select x.c * r.scale into v_prev from candles x
   where x.asset = r.candle_asset and x.tf in ('4h', '1h') and x.ts <= p_at - interval '24 hours'
   order by x.ts desc, x.tf desc limit 1;

  with lv as (
    select l.value::numeric px,
      case l.key
        when 'mo' then 'Monthly open' || case when not r.levels ? 'pmc' then ' (= prior month close)' else '' end
        when 'pmo' then 'Prior month open' when 'pmc' then 'Prior month close'
        when 'mon_h' then 'Monday high' when 'mon_l' then 'Monday low'
        when 'pdh' then 'Prior day high' when 'pdl' then 'Prior day low'
        when 'wo' then 'Weekly open' when 'pwh' then 'Prior week high' when 'pwl' then 'Prior week low'
        when 'sup' then 'Range low (' || coalesce(r.levels ->> 'range_src', '4h range') || ')'
        when 'res' then 'Range high (' || coalesce(r.levels ->> 'range_src', '4h range') || ')'
        when 'flip' then 'Bias flip (4h close above)'
      end label,
      case when l.key in ('sup', 'res', 'flip') then 'moonbag' else 'time' end src
    from jsonb_each_text(r.levels - 'range_src' - 'flip_lo' - 'flip_mine') l
    where l.value ~ '^-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?$'
  )
  select jsonb_agg(jsonb_build_object('label', label, 'px', px, 'dist_pct', round((px - v_px) / nullif(v_px, 0) * 100, 2), 'src', src) order by px desc)
    into v_ladder from lv where label is not null;

  select jsonb_agg(e order by (e ->> 'px')::numeric) into v_above
    from (select e from jsonb_array_elements(coalesce(v_ladder, '[]')) e where (e ->> 'px')::numeric > v_px order by (e ->> 'px')::numeric limit 2) a;
  select jsonb_agg(e order by (e ->> 'px')::numeric desc) into v_below
    from (select e from jsonb_array_elements(coalesce(v_ladder, '[]')) e where (e ->> 'px')::numeric <= v_px order by (e ->> 'px')::numeric desc limit 2) b;
  select e ->> 'label' into v_at from jsonb_array_elements(coalesce(v_ladder, '[]')) e
   where abs((e ->> 'px')::numeric - v_px) <= 0.5 * r.atr_4h order by abs((e ->> 'px')::numeric - v_px) limit 1;

  v_status := case
    when r.trigger is not null and (r.trigger ->> 'bar')::timestamptz > p_at - interval '8 hours'
         and abs(v_px - (r.trigger ->> 'px')::numeric) <= r.atr_4h
         and case when r.trigger ->> 'side' = 'long' then v_px > (r.trigger ->> 'px')::numeric else v_px < (r.trigger ->> 'px')::numeric end
      then 'TRIGGERED'
    when v_at is not null then 'AT LEVEL'
    else 'WAIT' end;

  return jsonb_build_object(
    'asset', pub_sym(r.asset), 'group', pub_group(r.asset), 'tv_symbol', r.tv_symbol,
    'price', v_px, 'price_at', v_px_at, 'chg_24h', round((v_px / nullif(v_prev, 0) - 1) * 100, 2),
    'levels_day', r.day, 'levels_at', r.computed_at,
    'ladder', coalesce(v_ladder, '[]'), 'above', coalesce(v_above, '[]'), 'below', coalesce(v_below, '[]'),
    'at_level', v_at, 'status', v_status,
    'trigger', case when v_status = 'TRIGGERED' then jsonb_build_object('side', r.trigger ->> 'side', 'px', (r.trigger ->> 'px')::numeric) end,
    'delayed', p_delayed);
end $$;

create or replace function public.pub_levels(p_tier text) returns jsonb
language plpgsql stable set search_path = public as $$
declare v_rows jsonb; v_locked jsonb;
begin
  if p_tier is null or p_tier not in ('free', 'pro') then raise exception 'pub_levels: tier must be free or pro'; end if;

  with assets as (
    select c.asset, c.section, c.sec, c.pos from mb_levels c where c.day = (select max(day) from mb_levels) and c.sec < 9
    union all
    select c.asset, c.section, c.sec, c.pos from market_levels c where c.day = (select max(day) from market_levels)
  )
  select jsonb_agg(x.j order by x.sec, x.pos) into v_rows from (
    select a.sec, a.pos, pub_asset_levels(a.asset, now(), false) || jsonb_build_object('section', a.section) j
      from assets a where p_tier = 'pro' or pub_sym(a.asset) = 'BTC') x
   where x.j ? 'asset';

  if p_tier = 'free' then
    with assets as (
      select c.asset, c.section, c.sec, c.pos from mb_levels c where c.day = (select max(day) from mb_levels) and c.sec < 9
      union all
      select c.asset, c.section, c.sec, c.pos from market_levels c where c.day = (select max(day) from market_levels)
    )
    select jsonb_agg(jsonb_build_object('asset', pub_sym(a.asset), 'group', pub_group(a.asset), 'section', a.section) order by a.sec, a.pos)
      into v_locked from assets a where pub_sym(a.asset) <> 'BTC';
  end if;

  return jsonb_build_object(
    'as_of', now(), 'tier', p_tier,
    'groups', jsonb_build_object(
      'Crypto', coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(v_rows, '[]')) e where e ->> 'group' = 'Crypto'), '[]'),
      'Stocks', coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(v_rows, '[]')) e where e ->> 'group' = 'Stocks'), '[]'),
      'Gold',   coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(v_rows, '[]')) e where e ->> 'group' = 'Gold'), '[]')),
    'locked_assets', coalesce(v_locked, '[]'),
    'notes', jsonb_build_object(
      'Stocks', 'Levels and market read. No stock trade signals yet. Prices from the hourly bar, during US market hours.'));
end $$;

revoke execute on function public.mkt_levels_refresh(), public.pub_asset_levels(text, timestamptz, boolean), public.pub_levels(text) from public, anon, authenticated;
grant execute on function public.mkt_levels_refresh(), public.pub_asset_levels(text, timestamptz, boolean), public.pub_levels(text) to service_role;

-- Schedules: fetch the starter stock list hourly (after the desk's own :50 Yahoo run), then refresh.
select cron.unschedule(jobid) from cron.job where jobname in ('mkt_yahoo_starter', 'mkt_levels_refresh');
select cron.schedule('mkt_yahoo_starter', '53 * * * *',
  $$select public.mb_yahoo_fetch(array['SPY','QQQ','GLD','TSLA','NVDA','PLTR','AMZN','MSFT','GOOG'], '1h', '5d');
    select public.mb_yahoo_fetch(array['SPY','QQQ','GLD','TSLA','NVDA','PLTR','AMZN','MSFT','GOOG'], '1d', '1mo')$$);
select cron.schedule('mkt_levels_refresh', '57 * * * *', $$select public.mkt_levels_refresh()$$);

-- Today page: the "other markets" strip also shows gold and the two index ETFs.
create or replace function public.pub_today(p_tier text) returns jsonb
language plpgsql stable set search_path = public as $$
declare v_levels jsonb; v_setups jsonb;
begin
  if p_tier is null or p_tier not in ('free', 'pro') then raise exception 'pub_today: tier must be free or pro'; end if;
  v_levels := pub_levels(p_tier);
  v_setups := pub_setups(p_tier);

  return jsonb_build_object(
    'as_of', now(), 'tier', p_tier,
    'brief', (select jsonb_build_object('date', d.thesis_date, 'regime', pub_clean(d.market_regime), 'bias', pub_clean(d.bias),
                 'scenario', pub_clean(d.primary_scenario), 'changes_mind', pub_clean(d.what_changes_our_mind), 'updated_at', d.created_at)
                from daily_thesis d where d.asset = 'MASTER' and d.status = 'active' order by d.created_at desc limit 1),
    'red_day', (select jsonb_build_object('day', e.day, 'red', e.red, 'events', pub_clean(e.events), 'updated_at', e.updated_at)
                  from econ_days e where e.day = (now() at time zone 'America/Phoenix')::date),
    'btc', (select e from jsonb_array_elements(v_levels -> 'groups' -> 'Crypto') e where e ->> 'asset' = 'BTC' limit 1),
    'assets', coalesce((select jsonb_agg(jsonb_build_object('asset', e ->> 'asset', 'group', e ->> 'group', 'section', e ->> 'section',
                  'price', e -> 'price', 'price_at', e -> 'price_at', 'chg_24h', e -> 'chg_24h',
                  'above', e -> 'above' -> 0, 'below', e -> 'below' -> 0, 'at_level', e -> 'at_level', 'status', e -> 'status'))
                from jsonb_array_elements((v_levels -> 'groups' -> 'Crypto') || (v_levels -> 'groups' -> 'Stocks') || (v_levels -> 'groups' -> 'Gold')) e
               where e ->> 'asset' <> 'BTC' and (e ->> 'section' in ('Core', 'Top 5', 'Gold') or e ->> 'asset' in ('SPY', 'QQQ'))), '[]'),
    'locked_assets', v_levels -> 'locked_assets',
    'setups', v_setups -> 'live',
    'locked', v_setups -> 'locked',
    'engine_7d', (select jsonb_build_object('sent', count(*) filter (where signal_at > now() - interval '7 days'),
                    'graded', count(r_net) filter (where exit_at > now() - interval '7 days'),
                    'net_r', round(sum(r_net) filter (where exit_at > now() - interval '7 days'), 2))
                    from prop_signals where pushed and not is_backtest and strategy_key <> 'my_plans'));
end $$;
revoke execute on function public.pub_today(text) from public, anon, authenticated;
grant execute on function public.pub_today(text) to service_role;
