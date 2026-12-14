-- CR-146 part 3 (journal #1602): the hourly setups note was posted every hour even when
-- nothing changed (#1608, #1610, #1611 were identical apart from paper-book counters).
-- Now it is written only when the trade picture changes (sent trades, setting-up levels,
-- A+ limits, ranked setups or the prop order book), plus one daily note at 7 AM Phoenix
-- so the pass tracker still reaches Grok every day.
-- Also: the headline said "nothing live or setting up right now" while the same note
-- listed a filled live trade under LIVE NOW. The fallback now says "no new setups".

create or replace function public.mb_setups_now()
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with t as (
    select v.*, k.strategy_key,
           case when k.strategy_key is not null then mb_ps_sizing(v.coin, v.entry, v.stop, k.strategy_key, v.side) end sz
      from v_setups_ranked v left join prop_strategies k on k.name = v.strategy
  ), tagged as (
    select t.*,
      coalesce((select 'A+ PROP: ' || string_agg(format('%s %s %s ($%s risk)', x->>'account', coalesce(x->>'qty', 'no room'), t.coin, coalesce(x->>'risk', '-')), ' · ')
                  from jsonb_array_elements(t.sz) x where x->>'status' = 'A+ PROP'),
               (select 'A+ but locked: ' || string_agg(format('%s (%s)', x->>'account', (select string_agg(value, '; ') from jsonb_array_elements_text(x->'locks'))), ' · ')
                  from jsonb_array_elements(t.sz) x where x->>'status' = 'A+ LOCKED'),
               'BloFin only (' || coalesce((select x->'locks'->>0 from jsonb_array_elements(t.sz) x limit 1), 'no prop check') || ')') prop
      from t
  )
  select coalesce(
    format('MOONBAG SETUPS — %s Phoenix', to_char(now() at time zone 'America/Phoenix', 'Dy HH12:MI AM'))
    || E'\nTOP 3:\n' || (select string_agg(format('%s. %s %s %s %s · stop %s · target %s (2R, hold to target) · %s%% away · %s (%s tested trades, %sR avg) · %s · %s',
           rank, coin, upper(side), case when stage = 'filled' then 'FILLED @' else 'limit' end, mb_px(entry), mb_px(stop), mb_px(tp), dist_pct, strategy, n, edge, stage, prop), E'\n' order by rank)
         from tagged where rank <= 3 and stage <> 'filled')
    || coalesce(E'\nALSO: ' || (select string_agg(format('%s %s %s (%s%% away, %s, %s)', coin, upper(side), mb_px(entry), dist_pct, stage, case when prop like 'A+%' then 'A+' else 'BloFin' end), ' · ' order by rank)
         from tagged where rank > 3 and stage <> 'filled'), '')
    || coalesce(E'\nIN A TRADE (paper record): ' || (select string_agg(format('%s %s @ %s · stop %s · target %s', coin, upper(side), mb_px(entry), mb_px(stop), mb_px(tp)), ' · ')
         from tagged where stage = 'filled'), '')
    || E'\nPROP (CR-136): A+ only, any coin: strategy record +0.35R or better over 29+ tested trades, not against the daily trend, money flow not against it (BTC/ETH/SOL). $60 risk. Up to 3 new trades a day, 3 open at once, 2 losses end the day. Hold to 2R.\n'
    || mb_prop_progress(),
    'MOONBAG SETUPS — no new setups right now.' || E'\n' || mb_prop_progress());
$function$;

create or replace function public.mb_hourly_setups()
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_eq numeric; t_live text; t_near text; t_aplus text; t text; v_fp text; v_last text; v_daily boolean;
begin
  select equity into v_eq from account_snapshots where venue = 'blofin' order by reported_at desc limit 1;
  -- 1) trades already sent and still valid (pending = limit not hit yet; filled = in the trade)
  select string_agg(format('%s %s %s @ %s · stop %s · target %s · %s · %s', p.coin, upper(p.side), case when p.status = 'filled' then 'FILLED' else 'LIMIT' end,
           mb_px(p.entry), mb_px(p.stop), mb_px(p.tp), g.name, mb_hourly_size(p.coin, p.entry, p.stop, v_eq, p.strategy_key, p.side)), E'\n' order by p.signal_at)
    into t_live
    from prop_signals p join prop_strategies g using (strategy_key)
   where g.status = 'live' and not g.lab_only and p.pushed and not p.is_backtest and p.status in ('pending','filled')
     and p.valid_until > now() - case when p.status = 'filled' then interval '10 days' else interval '0' end;
  -- 2) ladder levels setting up: not sent yet, price within 3% of the level
  select string_agg(format('%s %s limit %s (%s%% away) · stop %s · target %s · %s', z.coin, upper(z.side), mb_px(z.entry), z.dist, mb_px(z.stop), mb_px(z.tp),
           mb_hourly_size(z.coin, z.entry, z.stop, v_eq, z.strategy_key, z.side)), E'\n' order by z.dist)
    into t_near
    from (select distinct on (p.coin) p.*, round(abs(p.entry - x.c) / p.entry * 100, 2) dist
            from prop_signals p
            join lateral (select c from candles c where c.asset = p.coin and c.tf = '15m' order by ts desc limit 1) x on true
           where p.strategy_key = 'ladder_4h' and not p.is_backtest and not p.pushed and p.status = 'pending' and p.valid_until > now()
               and exists (select 1 from prop_strategies g where g.strategy_key = 'ladder_4h' and g.status = 'live')
               and not exists (select 1 from prop_signals q where q.strategy_key = 'ladder_4h' and q.coin = p.coin and q.pushed and not q.is_backtest and q.status in ('pending','filled'))
             order by p.coin, abs(p.entry - x.c) / p.entry) z
   where z.dist <= 3;
  -- 3) A+ limit setups from the limit desk
  select string_agg(format('%s %s A+ limit %s · stop %s · TP1 %s · %s', coin, upper(side), mb_px(entry), mb_px(stop), mb_px(tp1), mb_hourly_size(coin, entry, stop, v_eq, null::text, null::text)), E'\n')
    into t_aplus from v_setup_candidates where grade = 'A+';
  if t_live is null and t_near is null and t_aplus is null then return 'nothing'; end if;

  -- fingerprint of the trade picture only (no distances, balances or paper-book counters)
  v_fp := md5(concat_ws('|',
            (select string_agg(concat_ws(':', p.signal_id, p.status), ',' order by p.signal_id)
               from prop_signals p join prop_strategies g using (strategy_key)
              where g.status = 'live' and not g.lab_only and p.pushed and not p.is_backtest and p.status in ('pending','filled')
                and p.valid_until > now() - case when p.status = 'filled' then interval '10 days' else interval '0' end),
            (select string_agg(concat_ws(':', coin, side, entry), ',' order by coin, side, entry) from v_setup_candidates where grade = 'A+'),
            (select string_agg(concat_ws(':', coin, side, entry, stage), ',' order by coin, side, entry) from v_setups_ranked),
            case when t_near is null then '' else 'near:' || md5(regexp_replace(t_near, '\(\d+(\.\d+)?% away\)', '', 'g')) end,
            mb_order_book_text()));
  select refs->>'hourly_fp' into v_last
    from desk_journal where author = 'claude' and body like 'FOR GROK — HOURLY SETUPS%'
   order by id desc limit 1;
  v_daily := extract(hour from now() at time zone 'America/Phoenix') = 7;
  if v_last is not distinct from v_fp and not v_daily then return 'unchanged'; end if;

  t := format('FOR GROK — HOURLY SETUPS %s Phoenix. Tell Stavros now, in plain words. CR-136: every trade is 2R from a live strategy. Only lines marked A+ PROP (A+ only: +0.35R/29+ record, trend and money flow OK) carry his Breakout size ($60 risk, hold to 2R; up to 3 new a day, 3 open, 2 losses end the day). He places every order himself (BloFin and the Breakout prop accounts). BloFin: 1%% risk, max 2 BloFin trades at a time. Ask him which account he used and log it.',
         to_char(now() at time zone 'America/Phoenix', 'Dy HH12:MI AM'))
    || case when v_last is not distinct from v_fp then E'\n(Daily recap — nothing changed since the last note.)' else '' end
    || E'\n\n' || mb_setups_now()
    || coalesce(E'\n\nLIVE NOW (sent, still valid):\n' || t_live, '')
    || coalesce(E'\n\nSETTING UP (within 3% of the level, not triggered yet):\n' || t_near, '')
    || coalesce(E'\n\nA+ LIMIT SETUPS:\n' || t_aplus, '')
    || E'\n\nLive trades are on moonbag.ai → Setups ("Every trade Moonbag sent you"); setting-up levels move there when price gets within 1.5%. Every one is graded to the end whether he takes it or not. Analysis, not financial advice.';
  insert into desk_journal (author, recorded_by, kind, body, refs)
  values ('claude', 'claude', 'note', t, jsonb_build_object('hourly_fp', v_fp));
  return t;
end $function$;
