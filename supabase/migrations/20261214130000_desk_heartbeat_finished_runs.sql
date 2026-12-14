-- #1635: the 3-hourly note runs at :00, the same minute the prop engine (*/15) starts, so its newest row was still
-- 'running' and printed as "error running". Report the newest FINISHED run; flag a run only if it is stuck (>10 min).
create or replace function public.mb_desk_heartbeat()
 returns text language sql stable security definer set search_path to 'public', 'cron'
as $$
  with r as (
    select j.jobname, d.start_time, d.status, d.return_message,
           row_number() over (partition by j.jobname order by d.start_time desc) rn
      from cron.job_run_details d join cron.job j on j.jobid = d.jobid
     where j.jobname in ('mb_limit_desk', 'mb_setup_dead_check') and d.start_time > now() - interval '1 day'
       and (d.status <> 'running' or d.start_time < now() - interval '10 minutes')),
  l as (select * from r where rn = 1)
  select concat_ws(' · ',
    (select format('ORDER DESK: last run %s UTC, %s', to_char(start_time at time zone 'UTC', 'HH24:MI'),
              case when status = 'succeeded' then 'ok' when status = 'running' then 'error stuck since ' || to_char(start_time at time zone 'UTC', 'HH24:MI') || ' UTC'
                   else 'error ' || left(coalesce(nullif(return_message, ''), status), 80) end) from l where jobname = 'mb_limit_desk'),
    (select format('PROP ENGINE: last run %s UTC, %s', to_char(start_time at time zone 'UTC', 'HH24:MI'),
              case when status = 'succeeded' then 'ok' when status = 'running' then 'error stuck since ' || to_char(start_time at time zone 'UTC', 'HH24:MI') || ' UTC'
                   else 'error ' || left(coalesce(nullif(return_message, ''), status), 80) end) from l where jobname = 'mb_setup_dead_check'));
$$;
revoke all on function public.mb_desk_heartbeat() from public, anon, authenticated;

-- #1634 printed "Your plans ( trades of history, R avg ...)": my_plans has no backtest. Leave it out of the line, and
-- show the side limit for strategies that are live through the regime gate (CR-149).
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_ps_run'::regproc);
  v_new := replace(v_def,
    $o$select string_agg(format('%s (%s trades of history, %sR avg; live %s trades, %sR)', name, bt_n, bt_avg_r, coalesce(fwd_n, 0), coalesce(fwd_avg_r, 0)), '; ') from prop_strategies where status = 'live')$o$,
    $n$select string_agg(format('%s%s (%s trades of history, %sR avg; live %s trades, %sR)', name, case when gate_sides is not null then ' — ' || array_to_string(gate_sides, '/') || 's only (regime gate)' else '' end, bt_n, bt_avg_r, coalesce(fwd_n, 0), coalesce(fwd_avg_r, 0)), '; ') from prop_strategies where status = 'live' and strategy_key <> 'my_plans' and bt_n is not null)$n$);
  if v_new = v_def then raise exception 'patch failed: mb_ps_run watch line'; end if;
  execute v_new;
end $$;
