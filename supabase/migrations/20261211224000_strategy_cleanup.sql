-- Strategy line-up cleanup (Stavros 2026-12-11 21:28Z: "lets clean up the strategy side to give best user experience and
-- highest returns - i want to keep those winning strategies you found"). Based on the P0 re-test (lab_rt_trials, 2023-01 .. 2026-12).
-- NOT touched: sizing, risk limits, the A+ prop-size rule (prop_aplus_config, mb_aplus), mb_filter_learn, bt_* columns (A+ reads them).

-- 1) Re-test results on the strategy row (separate from bt_*, which the A+ sizing rule reads).
alter table public.prop_strategies
  add column if not exists rt_run text, add column if not exists rt_verdict text, add column if not exists rt_n int,
  add column if not exists rt_avg_r numeric, add column if not exists rt_oos_avg_r numeric, add column if not exists rt_at timestamptz;

update public.prop_strategies g set rt_run = t.run_key,
  rt_verdict = case when t.verdict->>'verdict' = 'pass' then 'pass'
                    when g.strategy_key in ('d10s2bo','d20s1bo','donchian_1d','d20s3bo','d30s2bo','d55s2bo') then 'unproven'
                    else t.verdict->>'verdict' end,
  rt_n = (t.verdict->>'filled')::int, rt_avg_r = (t.verdict->>'avg_r')::numeric, rt_oos_avg_r = (t.verdict->'oos'->>'avg_r')::numeric, rt_at = t.created_at
from public.lab_rt_trials t
where t.run_key = case g.strategy_key when 'donchian_1d' then 'rt:d20s2bo' else 'rt:' || g.strategy_key end and not t.is_baseline;

-- 2) Line-up. Paper strategies keep being scanned and graded (step 3), they are just not sent.
update public.prop_strategies set status = 'paper', updated_at = now(), status_reason = 'Re-test 2026-12-11: 0.00R a trade over 4,455 fills (2023-2026), no better than random entries; the +0.9R backtest was one 4-month window. Paper, still graded. Stavros approved cleanup.'
 where strategy_key = 'ladder_4h';
update public.prop_strategies set status = 'live', updated_at = now(), status_reason = 'Re-test 2026-12-11 PASS: +0.14R a trade over 1,770 fills, positive in up, down and sideways markets and on untouched older data. Back live (Stavros approved cleanup).'
 where strategy_key = 'h60s2bo';
update public.prop_strategies set status = 'live', updated_at = now(), status_reason = 'Re-test 2026-12-11 PASS: +0.11R a trade over 2,600 fills, +0.10R on untouched older data. Back live (Stavros approved cleanup).'
 where strategy_key = 'h30s2bo';
update public.prop_strategies set status = 'paper', updated_at = now(), status_reason = 'Re-test 2026-12-11 fail: same entries as h30s2bo with a wider stop, loses 0.15R a trade in sideways markets. h30s2bo/h60s2bo take its place. Paper, still graded.'
 where strategy_key = 'h30s3bo';
update public.prop_strategies set status = 'paper', updated_at = now(), status_reason = 'Daily breakouts merged into one live version (d20s1bo, the best-sampled). This variant is paper, still graded. Stavros approved cleanup.'
 where strategy_key in ('d10s2bo','d20s3bo','d30s2bo','d55s2bo','donchian_1d');
update public.prop_strategies set updated_at = now(), status_reason = 'The one live daily breakout (merged from six variants). Re-test +0.22R a trade over 114 fills since 2023, positive but not yet proven; building its record.'
 where strategy_key = 'd20s1bo';

insert into public.strategy_changes (book, change, reason, evidence, applied_to, status) values
 ('prop', 'Cleanup: ladder_4h live → paper; h60s2bo and h30s2bo paper → live; h30s3bo live → paper; daily breakouts merged into d20s1bo (d10s2bo, d20s3bo, d30s2bo, d55s2bo, donchian_1d → paper)',
  'Stavros 2026-12-11: clean up the strategy side for best user experience and highest returns, keep the winning strategies',
  'P0 re-test, lab_rt_trials rt:* (fill-realistic, 23 coins, 2023-01..2026-12, random baselines, walk-forward folds, regime split)', 'live', 'adopted');

-- 3) Engine edits (string-level, verified): paper strategies keep scanning; only live ladder sends alerts;
--    duplicate-signal tie-break and the owner note use re-test numbers where they exist.
do $do$
declare d text; o text;
begin
  d := pg_get_functiondef('public.mb_ps_run()'::regprocedure); o := d;
  d := replace(d, $a$where strategy_key = 'h30s2bo' and status = 'live' loop$a$, $a$where strategy_key = 'h30s2bo' and status <> 'off' loop$a$);
  d := replace(d, $a$where strategy_key = 'h60s2bo' and status = 'live' loop$a$, $a$where strategy_key = 'h60s2bo' and status <> 'off' loop$a$);
  d := replace(d, $a$where strategy_key = 'ladder_4h' and status = 'live' loop$a$, $a$where strategy_key = 'ladder_4h' and status <> 'off' loop$a$);
  d := replace(d, $a$g.strategy_key in ('d10s2bo','d20s1bo','d20s3bo','d30s2bo','d55s2bo') and g.status = 'live' loop$a$, $a$g.strategy_key in ('d10s2bo','d20s1bo','d20s3bo','d30s2bo','d55s2bo') and g.status <> 'off' loop$a$);
  d := replace(d, $a$g.bt_avg_r desc nulls last loop$a$, $a$coalesce(g.rt_avg_r, g.bt_avg_r) desc nulls last loop$a$);
  d := replace(d, $a$select p.*, g.name sname, g.bt_n, g.bt_avg_r, g.bt_win_pct, g.fwd_n, g.fwd_avg_r from prop_signals p$a$,
                  $a$select p.*, g.name sname, coalesce(g.rt_n, g.bt_n) bt_n, coalesce(g.rt_avg_r, g.bt_avg_r) bt_avg_r, g.bt_win_pct, g.fwd_n, g.fwd_avg_r from prop_signals p$a$);
  if (length(o) - length(d)) = 0 or position($a$h30s2bo' and status <> 'off'$a$ in d) = 0 or position($a$ladder_4h' and status <> 'off'$a$ in d) = 0
     or position($a$g.status <> 'off' loop$a$ in d) = 0 or position('coalesce(g.rt_avg_r, g.bt_avg_r) desc' in d) = 0 or position('coalesce(g.rt_n, g.bt_n) bt_n' in d) = 0 then
    raise exception 'mb_ps_run patch did not apply cleanly';
  end if;
  execute d;

  d := pg_get_functiondef('public.mb_ladder_release()'::regprocedure); o := d;
  d := replace(d, $a$where p.strategy_key = 'ladder_4h' and not p.is_backtest and not p.pushed and p.status = 'pending' and p.valid_until > now()$a$,
                  $a$where p.strategy_key = 'ladder_4h' and not p.is_backtest and not p.pushed and p.status = 'pending' and p.valid_until > now()
       and exists (select 1 from prop_strategies g where g.strategy_key = 'ladder_4h' and g.status = 'live')$a$);
  if d = o then raise exception 'mb_ladder_release patch did not apply'; end if;
  execute d;

  d := pg_get_functiondef('public.mb_hourly_setups()'::regprocedure); o := d;
  d := replace(d, $a$where p.strategy_key = 'ladder_4h' and not p.is_backtest and not p.pushed and p.status = 'pending' and p.valid_until > now()$a$,
                  $a$where p.strategy_key = 'ladder_4h' and not p.is_backtest and not p.pushed and p.status = 'pending' and p.valid_until > now()
               and exists (select 1 from prop_strategies g where g.strategy_key = 'ladder_4h' and g.status = 'live')$a$);
  if d = o then raise exception 'mb_hourly_setups patch did not apply'; end if;
  execute d;
end $do$;

-- 4) New pause / promote / retire rule (replaces CR-91's 10-trade rule and the in-sample history gate).
--    Forward = graded live/paper trades in the last 180 days. "Clearly negative" = the 95% upper bound of the
--    average is below 0 (one-sided), which needs evidence, not a short losing run.
--    live  -> paper : 20+ forward trades and clearly negative, or forward total <= -20R (safety brake)
--    paper -> live  : only with a re-test PASS (lab_gate) and forward not clearly negative
--    paper -> off   : 40+ forward trades, clearly negative, and no re-test PASS
create or replace function public.mb_ps_tune()
 returns jsonb language plpgsql set search_path to 'public' as $function$
declare s record; v_new text; v_why text; f record; v_ucb numeric; v_changes jsonb := '[]'::jsonb;
begin
  perform mb_ps_stats();
  for s in select * from prop_strategies where status <> 'off' and strategy_key <> 'my_plans' loop
    select count(r_net) n, avg(r_net) m, stddev_samp(r_net) sd, coalesce(sum(r_net), 0) tot into f
      from prop_signals where strategy_key = s.strategy_key and not is_backtest and r_net is not null and signal_at > now() - interval '180 days';
    v_ucb := case when f.n >= 2 then f.m + 1.645 * f.sd / sqrt(f.n::numeric) end;
    v_new := s.status; v_why := null;
    if s.lab_only then v_new := 'paper'; v_why := 'lab only (never pushed)';
    elsif s.status = 'live' and f.n >= 20 and v_ucb < 0 then
      v_new := 'paper'; v_why := format('forward record clearly negative: %s trades, %sR avg (95%% upper bound %sR)', f.n, round(f.m, 3), round(v_ucb, 3));
    elsif s.status = 'live' and f.tot <= -20 then
      v_new := 'paper'; v_why := format('safety brake: forward trades down %sR in total', round(f.tot, 2));
    elsif s.status = 'paper' and f.n >= 40 and v_ucb < 0 and coalesce(s.rt_verdict, '') <> 'pass' then
      v_new := 'off'; v_why := format('retired: %s forward trades, %sR avg, clearly negative, no re-test pass', f.n, round(f.m, 3));
    elsif s.status = 'paper' and s.rt_verdict = 'pass' and not (coalesce(f.n, 0) >= 20 and v_ucb < 0) and f.tot > -20 then
      v_new := 'live'; v_why := format('re-test pass (%s fills, %sR a trade) and forward record not negative', s.rt_n, s.rt_avg_r);
    end if;
    if v_new is distinct from s.status then
      update prop_strategies set status = v_new, status_reason = v_why, updated_at = now() where strategy_key = s.strategy_key;
      v_changes := v_changes || jsonb_build_object('strategy', s.strategy_key, 'from', s.status, 'to', v_new, 'why', v_why);
      if not s.lab_only or s.status = 'live' then
        insert into strategy_changes (book, change, reason, applied_to, status) values ('prop',
          format('Gate auto: %s %s → %s', s.name, s.status, v_new), coalesce(v_why, ''), 'live', 'adopted');
        insert into desk_journal (author, recorded_by, kind, body) values ('claude', 'claude', 'note',
          format('FOR GROK — PROP ENGINE: "%s" moved %s → %s (%s). %s', s.name, s.status, v_new, v_why,
            case when v_new = 'live' then 'Its trades now come to you as PROP TRADE notes; relay them to Stavros.' else 'Its trades are still tracked, but no longer sent to Stavros.' end));
      end if;
    end if;
  end loop;
  return v_changes;
end $function$;

-- 5) What members see: "live" only for strategies that are live AND passed the re-test. Everything else that still
--    runs shows as "testing". Level-limit kinds have not passed a re-test, so they show as "testing" too.
create or replace function public.pub_strategy_stage(p_key text)
returns text language sql stable set search_path to 'public' as $$
  select case when g.status = 'live' and g.rt_verdict = 'pass' then 'live'
              when g.status in ('live', 'paper') then 'testing' else 'retired' end
    from prop_strategies g where g.strategy_key = p_key;
$$;
revoke all on function public.pub_strategy_stage(text) from public, anon, authenticated;

do $do$
declare d text; o text;
begin
  d := pg_get_functiondef('public.pub_setup_rows(timestamptz)'::regprocedure); o := d;
  d := replace(d, $a$case g.status when 'live' then 'live' when 'paper' then 'testing' else 'retired' end,$a$, $a$pub_strategy_stage(g.strategy_key),$a$);
  d := replace(d, $a$x.created_at > now() - interval '7 days') then 'live' else 'retired' end,$a$, $a$x.created_at > now() - interval '7 days') then 'testing' else 'retired' end,$a$);
  if position('pub_strategy_stage(g.strategy_key)' in d) = 0 or position($a$interval '7 days') then 'testing'$a$ in d) = 0 then
    raise exception 'pub_setup_rows patch did not apply';
  end if;
  execute d;

  d := pg_get_functiondef('public.pub_scorecard(integer)'::regprocedure); o := d;
  d := replace(d, $a$select g.name, g.status, count(*) n,$a$, $a$select g.name, pub_strategy_stage(g.strategy_key) status, count(*) n,$a$);
  d := replace(d, $a$group by g.name, g.status)$a$, $a$group by g.name, g.strategy_key)$a$);
  d := replace(d, $a$'status', case status when 'live' then 'live' when 'paper' then 'testing' else 'retired' end,$a$, $a$'status', status,$a$);
  if position('pub_strategy_stage(g.strategy_key) status' in d) = 0 or position($a$'status', status,$a$ in d) = 0 then
    raise exception 'pub_scorecard patch did not apply';
  end if;
  execute d;

  d := pg_get_functiondef('public.pub_strategies()'::regprocedure); o := d;
  d := replace(d, $a$'stage', case when g.status = 'live' or s.strategy_key like 'lvl_%' then 'live' when g.status = 'paper' then 'testing' else 'retired' end,$a$,
                  $a$'stage', case when s.strategy_key like 'lvl_%' then 'testing' else coalesce(pub_strategy_stage(s.strategy_key), 'retired') end,
             'validated', coalesce(g.rt_verdict = 'pass', false), 'retest_trades', g.rt_n, 'retest_avg_r', g.rt_avg_r,$a$);
  if d = o then raise exception 'pub_strategies patch did not apply'; end if;
  execute d;
end $do$;

-- 6) Public descriptions that changed with the line-up.
update public.strategy_public set summary = '4H breakouts taken only when the daily trend agrees. Validated on four years of data.',
  detail = 'When price closes beyond its recent 4H range in the same direction as the daily trend, the move tends to extend. Re-tested on four years of history across two dozen coins with realistic fills: positive in rising, falling and sideways markets.', updated_at = now()
 where strategy_key = 'h30s2bo';
update public.strategy_public set summary = 'Breakouts of longer 4H ranges, with the daily trend. Validated on four years of data.',
  detail = 'Waits for price to clear a longer stretch of 4H history before joining the trend: fewer, cleaner signals. Re-tested on four years of history across two dozen coins with realistic fills: positive in rising, falling and sideways markets.', updated_at = now()
 where strategy_key = 'h60s2bo';
update public.strategy_public set summary = 'Wide-stop 4H breakout. Moved to testing.',
  detail = 'Same entries as the main 4H breakout with a wider stop. It gave back its gains in sideways markets, so the tighter versions replaced it. Still tracked.', updated_at = now()
 where strategy_key = 'h30s3bo';
update public.strategy_public set summary = 'Resting limits at 4H swing levels with the trend. Moved to testing.',
  detail = 'Waits at the last swing high or low with a resting limit. Over four years of history it broke even after costs, so it no longer sends setups while it is re-worked. Still tracked.', updated_at = now()
 where strategy_key = 'ladder_4h';
update public.strategy_public set public_name = 'Daily trend breakout', summary = 'Classic daily breakout in the direction of the trend on the majors. Building its record.',
  detail = 'A daily close beyond a multi-week range, while the medium-term trend points the same way, is one of the most studied trend signals in any market. Held for days to weeks. Positive so far but still building the sample needed to call it proven.', updated_at = now()
 where strategy_key = 'd20s1bo';
update public.strategy_public set show = false, updated_at = now() where strategy_key in ('d10s2bo','d20s3bo','d30s2bo','d55s2bo','donchian_1d');
