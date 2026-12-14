-- Journal #1626 (RockBot, founder system review 12/13) + Stavros 2026-12-14 02:37Z "make it every 3 hours": every setups note carries
--   "ORDER DESK: last run <time> UTC, ok" or "... error <short reason>"
-- The full note posts when the trade picture changes (and at 7 AM Phoenix). When nothing changed, a one-line heartbeat
-- note is posted once the newest setups note is about 3 hours old. RockBot alerts Stavros once if the newest
-- "FOR GROK — HOURLY SETUPS" note is over 4 hours old.

create or replace function public.mb_desk_heartbeat()
 returns text
 language sql
 stable security definer
 set search_path to 'public', 'cron'
as $$
  select concat_ws(' · ',
    (select format('ORDER DESK: last run %s UTC, %s', to_char(d.start_time at time zone 'UTC', 'HH24:MI'),
              case when d.status = 'succeeded' then 'ok' else 'error ' || left(coalesce(nullif(d.return_message, ''), d.status), 80) end)
       from cron.job_run_details d join cron.job j on j.jobid = d.jobid
      where j.jobname = 'mb_limit_desk' order by d.start_time desc limit 1),
    (select format('PROP ENGINE: last run %s UTC, %s', to_char(d.start_time at time zone 'UTC', 'HH24:MI'),
              case when d.status = 'succeeded' then 'ok' else 'error ' || left(coalesce(nullif(d.return_message, ''), d.status), 80) end)
       from cron.job_run_details d join cron.job j on j.jobid = d.jobid
      where j.jobname = 'mb_setup_dead_check' order by d.start_time desc limit 1));
$$;
revoke all on function public.mb_desk_heartbeat() from public, anon, authenticated;

create or replace function public.mb_hourly_setups()
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_eq numeric; t_live text; t_near text; t_aplus text; t text; v_fp text; v_last text; v_last_id bigint; v_last_at timestamptz; v_daily boolean; v_hb text;
begin
  v_hb := coalesce(mb_desk_heartbeat(), 'ORDER DESK: no run found, error no cron history');
  select equity into v_eq from account_snapshots where venue = 'blofin' order by reported_at desc limit 1;
  select string_agg(format('%s %s %s @ %s · stop %s · target %s · %s · %s', p.coin, upper(p.side), case when p.status = 'filled' then 'FILLED' else 'LIMIT' end,
           mb_px(p.entry), mb_px(p.stop), mb_px(p.tp), g.name, mb_hourly_size(p.coin, p.entry, p.stop, v_eq, p.strategy_key, p.side)), E'\n' order by p.signal_at)
    into t_live
    from prop_signals p join prop_strategies g using (strategy_key)
   where g.status = 'live' and not g.lab_only and p.pushed and not p.is_backtest and p.status in ('pending','filled')
     and p.valid_until > now() - case when p.status = 'filled' then interval '10 days' else interval '0' end;
  select string_agg(format('%s %s limit %s (%s%% away) · stop %s · target %s · %s', z.coin, upper(z.side), mb_px(z.entry), z.dist, mb_px(z.stop), mb_px(z.tp),
           mb_hourly_size(z.coin, z.entry, z.stop, v_eq, z.strategy_key, z.side)), E'\n' order by z.dist)
    into t_near
    from (select distinct on (p.coin) p.*, round(abs(p.entry - x.c) / p.entry * 100, 2) dist
            from prop_signals p
            join lateral (select c from candles c where c.asset = p.coin and c.tf = '15m' order by ts desc limit 1) x on true
           where p.strategy_key = 'ladder_4h' and not p.is_backtest and not p.pushed and p.status = 'pending' and p.valid_until > now()
               and exists (select 1 from prop_strategies g where g.strategy_key = 'ladder_4h' and g.status = 'live')
               and not exists (select 1 from prop_signals q where q.strategy_key = 'ladder_4h' and q.coin = p.coin and q.pushed and not q.is_backtest and q.status in ('pending','filled'))
               and mb_gate_side_ok('ladder_4h', p.side)
             order by p.coin, abs(p.entry - x.c) / p.entry) z
   where z.dist <= 3;
  select string_agg(format('%s %s A+ limit %s · stop %s · TP1 %s · %s', coin, upper(side), mb_px(entry), mb_px(stop), mb_px(tp1), mb_hourly_size(coin, entry, stop, v_eq, null::text, null::text)), E'\n')
    into t_aplus from v_setup_candidates where grade = 'A+';

  select refs->>'hourly_fp', created_at into v_last, v_last_at
    from desk_journal where author = 'claude' and body like 'FOR GROK — HOURLY SETUPS%' and refs ? 'hourly_fp'
   order by id desc limit 1;
  select id into v_last_id
    from desk_journal where author = 'claude' and body like 'FOR GROK — HOURLY SETUPS%' and refs ? 'hourly_fp' and not refs ? 'heartbeat'
   order by id desc limit 1;

  if t_live is null and t_near is null and t_aplus is null then
    v_fp := md5('nothing');
  else
    v_fp := md5(concat_ws('|',
              (select string_agg(concat_ws(':', p.signal_id, p.status), ',' order by p.signal_id)
                 from prop_signals p join prop_strategies g using (strategy_key)
                where g.status = 'live' and not g.lab_only and p.pushed and not p.is_backtest and p.status in ('pending','filled')
                  and p.valid_until > now() - case when p.status = 'filled' then interval '10 days' else interval '0' end),
              (select string_agg(concat_ws(':', coin, side, entry), ',' order by coin, side, entry) from v_setup_candidates where grade = 'A+'),
              (select string_agg(concat_ws(':', coin, side, entry, stage), ',' order by coin, side, entry) from v_setups_ranked),
              case when t_near is null then '' else 'near:' || md5(regexp_replace(t_near, '\(\d+(\.\d+)?% away\)', '', 'g')) end,
              mb_order_book_text()));
  end if;
  v_daily := extract(hour from now() at time zone 'America/Phoenix') = 7;

  -- Nothing changed (or nothing live) and not the 7 AM recap: one heartbeat line, so the note's age stays a liveness check.
  if (v_last is not distinct from v_fp or v_fp = md5('nothing')) and not v_daily then
    -- every 3 hours (cron runs on the hour, so 2h50m keeps it on the 3-hour beat)
    if v_last_at > now() - interval '2 hours 50 minutes' and v_last is not distinct from v_fp then return 'unchanged'; end if;
    t := format('FOR GROK — HOURLY SETUPS %s Phoenix: %s. %s',
           to_char(now() at time zone 'America/Phoenix', 'Dy HH12:MI AM'),
           case when v_fp = md5('nothing') then 'nothing live or setting up, order book ' || lower(replace(mb_order_book_text(), 'ORDER BOOK: ', ''))
                else format('no change since #%s', v_last_id) end,
           v_hb);
    insert into desk_journal (author, recorded_by, kind, body, refs)
    values ('claude', 'claude', 'note', t, jsonb_build_object('hourly_fp', v_fp, 'heartbeat', true));
    return t;
  end if;

  t := format('FOR GROK — HOURLY SETUPS %s Phoenix. Tell Stavros now, in plain words. CR-136: every trade is 2R from a live strategy. Only lines marked A+ PROP (A+ only: +0.35R/29+ record, trend and money flow OK) carry his Breakout size ($60 risk, hold to 2R; up to 3 new a day, 3 open, 2 losses end the day). He places every order himself (BloFin and the Breakout prop accounts). BloFin: 1%% risk, max 2 BloFin trades at a time. Ask him which account he used and log it.',
         to_char(now() at time zone 'America/Phoenix', 'Dy HH12:MI AM'))
    || E'\n' || v_hb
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
