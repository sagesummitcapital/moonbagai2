-- CR-149 regime gate (Stavros 2026-12-14 02:37Z: "yes mark them as standby on the app"; "i think its a 15% move up or
-- down, doesnt have to be a certain direction"). Docs: docs/launch/CR_REGIME_GATE_1214.md.
--
-- 1) New status 'standby': a strategy that loses overall but may win in a named market regime. Still scanned and graded
--    like paper, never sent, never auto-promoted or retired by mb_ps_tune (which only acts on 'live' and 'paper').
-- 2) strategy_regimes: per strategy + side + regime, the 4-year re-test record. Regimes are BTC's 30-day move:
--    btc_up15 (> +15%), btc_down15 (< -15%), btc_big15 (either way), btc_quiet15 (within ±15%).
--    Gate passes (CR-136 bar): 29+ trades, +0.35R or better, positive in 3 of 4 years (years with 5+ trades), and for
--    btc_big15 both directions must each have 10+ trades and a positive average (so an "either way" gate is not just
--    the up-moves under another name).
-- 3) mb_regime_gate() daily: a standby strategy goes live for the sides whose passing regime is active now, and back to
--    standby when it ends, with a FOR GROK note on every switch. prop_strategies.gate_sides limits a gated strategy to
--    those sides on every send path (mb_gate_side_ok). Strategies that are live on their own are never touched.
-- Prop rules, sizing and orders are unchanged.

-- ---------------------------------------------------------------- status + columns
alter table public.prop_strategies drop constraint if exists prop_strategies_status_check;
alter table public.prop_strategies add constraint prop_strategies_status_check check (status = any (array['live', 'paper', 'off', 'standby']));
alter table public.prop_strategies
  add column if not exists gate_sides text[],
  add column if not exists gate_regime text,
  add column if not exists gate_changed_at timestamptz;

-- ---------------------------------------------------------------- regime record
create table if not exists public.strategy_regimes (
  strategy_key text not null,
  side text not null,
  regime_key text not null,
  n integer not null,
  avg_r numeric,
  win_pct numeric,
  max_dd_r numeric,
  years jsonb,
  years_n integer,
  years_pos integer,
  up_n integer, up_avg numeric, down_n integer, down_avg numeric,
  verdict text not null check (verdict in ('pass', 'fail', 'too_few')),
  why text,
  run_key text,
  computed_at timestamptz not null default now(),
  primary key (strategy_key, side, regime_key)
);
alter table public.strategy_regimes enable row level security;

create or replace function public.mb_regime_label(p_key text)
 returns text language sql immutable as $$
  select case p_key when 'btc_up15' then 'BTC up more than 15% over 30 days'
                    when 'btc_down15' then 'BTC down more than 15% over 30 days'
                    when 'btc_big15' then 'BTC moved more than 15% over 30 days, either way'
                    when 'btc_quiet15' then 'BTC within ±15% over 30 days'
                    else p_key end;
$$;

/** BTC's 30-day return as of the latest daily close (live candles). */
create or replace function public.mb_btc_r30_now()
 returns numeric language sql stable security definer set search_path to 'public' as $$
  with d as (select ts, c from candles where asset = 'BTC' and tf = '1d' order by ts desc limit 31)
  select (select c from d order by ts desc limit 1) / nullif((select c from d order by ts asc limit 1), 0) - 1
   where (select count(*) from d) = 31;
$$;

create or replace function public.mb_regime_active(p_key text, p_r30 numeric)
 returns boolean language sql immutable as $$
  select case when p_r30 is null then false
              when p_key = 'btc_up15' then p_r30 > 0.15
              when p_key = 'btc_down15' then p_r30 < -0.15
              when p_key = 'btc_big15' then abs(p_r30) > 0.15
              when p_key = 'btc_quiet15' then abs(p_r30) <= 0.15
              else false end;
$$;

/** Rebuilds strategy_regimes from each strategy's 4-year re-test run (lab_rt_signals, realistic fills, net R). */
create or replace function public.mb_regime_refresh()
 returns integer language plpgsql security definer set search_path to 'public' as $$
declare v int;
begin
  delete from strategy_regimes;
  with b as (select ts::date d, c / nullif(lag(c, 30) over (order by ts), 0) - 1 r30 from lab_bars_1d where asset = 'BTC'),
  x as (
    select s.strategy_key, s.side, s.r_net, s.fill_at, b.r30, g.rt_run
      from lab_rt_signals s join prop_strategies g on g.strategy_key = s.strategy_key and s.run_key = g.rt_run
      join b on b.d = (s.fill_at::date - 1)
     where s.r_net is not null and b.r30 is not null and not coalesce(g.lab_only, false)),
  k as (select unnest(array['btc_up15', 'btc_down15', 'btc_big15', 'btc_quiet15']) regime_key),
  t as (select x.*, k.regime_key from x cross join k where mb_regime_active(k.regime_key, x.r30)),
  dd as (select strategy_key, side, regime_key, max(peak - cum) max_dd from (
           select *, max(cum) over (partition by strategy_key, side, regime_key order by fill_at rows unbounded preceding) peak
             from (select *, sum(r_net) over (partition by strategy_key, side, regime_key order by fill_at rows unbounded preceding) cum from t) a) b
          group by 1, 2, 3),
  yr as (select strategy_key, side, regime_key, extract(year from fill_at)::int y, count(*) n, avg(r_net) a from t group by 1, 2, 3, 4),
  yy as (select strategy_key, side, regime_key, jsonb_object_agg(y::text, jsonb_build_object('n', n, 'avg_r', round(a, 3))) years,
                count(*) filter (where n >= 5) years_n, count(*) filter (where n >= 5 and a > 0) years_pos
           from yr group by 1, 2, 3),
  agg as (select strategy_key, side, regime_key, max(rt_run) run_key, count(*) n, avg(r_net) avg_r, 100.0 * avg((r_net > 0)::int) win_pct,
                 count(*) filter (where r30 > 0) up_n, avg(r_net) filter (where r30 > 0) up_avg,
                 count(*) filter (where r30 < 0) down_n, avg(r_net) filter (where r30 < 0) down_avg
            from t group by 1, 2, 3)
  insert into strategy_regimes (strategy_key, side, regime_key, n, avg_r, win_pct, max_dd_r, years, years_n, years_pos,
                                up_n, up_avg, down_n, down_avg, verdict, why, run_key)
  select a.strategy_key, a.side, a.regime_key, a.n, round(a.avg_r, 3), round(a.win_pct, 1), round(dd.max_dd, 1), yy.years, yy.years_n, yy.years_pos,
         a.up_n, round(a.up_avg, 3), a.down_n, round(a.down_avg, 3),
         case when a.n < 29 then 'too_few'
              when a.avg_r >= 0.35 and yy.years_pos >= greatest(3, ceil(0.75 * yy.years_n))
                   and (a.regime_key <> 'btc_big15' or (a.up_n >= 10 and a.down_n >= 10 and a.up_avg > 0 and a.down_avg > 0)) then 'pass'
              else 'fail' end,
         case when a.n < 29 then format('%s trades, needs 29', a.n)
              when a.avg_r < 0.35 then format('%sR avg, needs +0.35R', round(a.avg_r, 2))
              when yy.years_pos < greatest(3, ceil(0.75 * yy.years_n)) then format('positive in %s of %s years', yy.years_pos, yy.years_n)
              when a.regime_key = 'btc_big15' and not (a.up_n >= 10 and a.down_n >= 10 and a.up_avg > 0 and a.down_avg > 0)
                then format('only works one way: up %s trades %sR, down %s trades %sR', a.up_n, round(coalesce(a.up_avg, 0), 2), a.down_n, round(coalesce(a.down_avg, 0), 2))
              else format('%s trades, %sR avg, positive in %s of %s years', a.n, round(a.avg_r, 2), yy.years_pos, yy.years_n) end,
         a.run_key
    from agg a join dd using (strategy_key, side, regime_key) join yy using (strategy_key, side, regime_key);
  get diagnostics v = row_count;
  return v;
end $$;

/** False only for a gated strategy (live through the regime gate) on a side its regime does not cover. */
create or replace function public.mb_gate_side_ok(p_key text, p_side text)
 returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select g.gate_sides is null or p_side = any (g.gate_sides) from prop_strategies g where g.strategy_key = p_key), true);
$$;

/** One line for alerts: the in-regime record that put a gated strategy live. Empty for ordinary strategies. */
create or replace function public.mb_gate_line(p_key text, p_side text)
 returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce((select format('Regime gate: %s — %s trades in that regime over 4 years, %sR avg, %s%% wins',
                                 mb_regime_label(r.regime_key), r.n, r.avg_r, round(r.win_pct))
                     from prop_strategies g join strategy_regimes r on r.strategy_key = g.strategy_key and r.side = p_side and r.regime_key = g.gate_regime
                    where g.strategy_key = p_key and g.gate_sides is not null), '');
$$;

/** Daily: refresh the regime record, then switch standby strategies on/off with the live regime. Returns the changes. */
create or replace function public.mb_regime_gate()
 returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_r30 numeric := mb_btc_r30_now(); s record; v_sides text[]; v_regime text; v_changes jsonb := '[]'::jsonb; v_rec text;
begin
  perform mb_regime_refresh();
  if v_r30 is null then return jsonb_build_object('error', 'no BTC daily closes'); end if;
  for s in select * from prop_strategies where status = 'standby' or (status = 'live' and gate_sides is not null) loop
    select array_agg(distinct r.side order by r.side), min(r.regime_key) into v_sides, v_regime
      from strategy_regimes r where r.strategy_key = s.strategy_key and r.verdict = 'pass' and mb_regime_active(r.regime_key, v_r30);
    select string_agg(format('%s %s: %s trades, %sR avg, %s%% wins', r.side, mb_regime_label(r.regime_key), r.n, r.avg_r, round(r.win_pct)), '; ')
      into v_rec from strategy_regimes r where r.strategy_key = s.strategy_key and r.verdict = 'pass' and mb_regime_active(r.regime_key, v_r30);
    if v_sides is not null and (s.status = 'standby' or s.gate_sides is distinct from v_sides) then
      update prop_strategies set status = 'live', gate_sides = v_sides, gate_regime = v_regime, gate_changed_at = now(), updated_at = now(),
             status_reason = format('regime gate on: %s (BTC %s%% over 30 days)', mb_regime_label(v_regime), round(v_r30 * 100, 1))
       where strategy_key = s.strategy_key;
      insert into desk_journal (author, recorded_by, kind, body) values ('claude', 'claude', 'note',
        format('FOR GROK — REGIME GATE ON: "%s" is live again for %s only, because %s (BTC %s%% over 30 days). Its record in this regime over 4 years: %s. Its trades now come as PROP TRADE / LADDER notes on those sides; other sides stay tracked, not sent. Sizing and prop rules unchanged. Tell Stavros in one line.',
          s.name, array_to_string(v_sides, ' and '), lower(mb_regime_label(v_regime)), round(v_r30 * 100, 1), v_rec));
      v_changes := v_changes || jsonb_build_object('strategy', s.strategy_key, 'to', 'live', 'sides', v_sides, 'regime', v_regime);
    elsif v_sides is null and s.status = 'live' then
      update prop_strategies set status = 'standby', gate_sides = null, gate_regime = null, gate_changed_at = now(), updated_at = now(),
             exec_approved = false, status_reason = format('regime gate off: BTC %s%% over 30 days', round(v_r30 * 100, 1))
       where strategy_key = s.strategy_key;
      insert into desk_journal (author, recorded_by, kind, body) values ('claude', 'claude', 'note',
        format('FOR GROK — REGIME GATE OFF: "%s" is back on STANDBY (BTC %s%% over 30 days; its winning regime ended). Still tracked, no longer sent. Open trades it already sent are graded to the end. Tell Stavros in one line.',
          s.name, round(v_r30 * 100, 1)));
      v_changes := v_changes || jsonb_build_object('strategy', s.strategy_key, 'to', 'standby');
    end if;
  end loop;
  return jsonb_build_object('btc_r30', round(v_r30, 4), 'changes', v_changes);
end $$;
revoke all on function public.mb_regime_refresh() from public, anon, authenticated;
revoke all on function public.mb_regime_gate() from public, anon, authenticated;

-- ---------------------------------------------------------------- side limit on every send path
-- Each patch must apply exactly once or the migration fails (nothing half-done).
do $$
declare v_def text; v_new text;
begin
  -- mb_ps_run step 3: PROP TRADE sends
  v_def := pg_get_functiondef('public.mb_ps_run'::regproc);
  v_new := replace(v_def, 'where g.status = ''live'' and not g.lab_only and p.strategy_key not in (''ladder_4h'',''gold_1d'')',
                          'where g.status = ''live'' and not g.lab_only and mb_gate_side_ok(p.strategy_key, p.side) and p.strategy_key not in (''ladder_4h'',''gold_1d'')');
  if v_new = v_def then raise exception 'patch failed: mb_ps_run'; end if;
  execute v_new;

  -- mb_ladder_release: ladder alerts; also the alert's record line (the old hard-coded "+0.82R" was the build window)
  v_def := pg_get_functiondef('public.mb_ladder_release'::regproc);
  v_new := replace(v_def, 'and exists (select 1 from prop_strategies g where g.strategy_key = ''ladder_4h'' and g.status = ''live'')',
                          'and exists (select 1 from prop_strategies g where g.strategy_key = ''ladder_4h'' and g.status = ''live'') and mb_gate_side_ok(''ladder_4h'', p.side)');
  v_new := replace(v_new, 'Strategy: limit at the 4H swing level with the trend (225 trades of history, +0.82R avg, 61%% wins).',
                          'Strategy: limit at the 4H swing level with the trend. %s.');
  v_new := replace(v_new, 'to_char(s.valid_until at time zone ''America/Phoenix'', ''Dy Mon DD HH12:MI AM'')));',
                          'to_char(s.valid_until at time zone ''America/Phoenix'', ''Dy Mon DD HH12:MI AM''), coalesce(nullif(mb_gate_line(s.strategy_key, s.side), ''''), ''Record on the Strategy lab page'')));');
  if v_new = v_def or v_new not like '%mb_gate_side_ok(''ladder_4h'', p.side)%' or v_new not like '%mb_gate_line(s.strategy_key, s.side)%'
     or v_new like '%225 trades of history%' then
    raise exception 'patch failed: mb_ladder_release';
  end if;
  execute v_new;

  -- mb_limit_desk: PLACE LIMIT orders
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, 'p.status = ''pending'' and g.status = ''live'' and p.valid_until > now() + interval ''30 minutes''',
                          'p.status = ''pending'' and g.status = ''live'' and mb_gate_side_ok(p.strategy_key, p.side) and p.valid_until > now() + interval ''30 minutes''');
  if v_new = v_def then raise exception 'patch failed: mb_limit_desk'; end if;
  execute v_new;

  -- mb_trade_watch: watch list
  v_def := pg_get_functiondef('public.mb_trade_watch'::regproc);
  v_new := replace(v_def, 'p.valid_until > now() + interval ''1 hour'' and g.status = ''live''',
                          'p.valid_until > now() + interval ''1 hour'' and g.status = ''live'' and mb_gate_side_ok(p.strategy_key, p.side)');
  if v_new = v_def then raise exception 'patch failed: mb_trade_watch'; end if;
  execute v_new;

  -- v_setups_ranked: Setups page and Grok's setups-now
  v_def := pg_get_viewdef('public.v_setups_ranked'::regclass);
  v_new := replace(v_def, 'WHERE ((g.status = ''live''::text) AND (NOT g.lab_only) AND (NOT p.is_backtest)',
                          'WHERE ((g.status = ''live''::text) AND (NOT g.lab_only) AND mb_gate_side_ok(p.strategy_key, p.side) AND (NOT p.is_backtest)');
  if v_new = v_def then raise exception 'patch failed: v_setups_ranked'; end if;
  execute 'create or replace view public.v_setups_ranked as ' || rtrim(trim(v_new), ';');
end $$;

-- ---------------------------------------------------------------- how standby shows
create or replace function public.pub_strategy_stage(p_key text)
 returns text language sql stable set search_path to 'public' as $function$
  select case when g.status = 'live' then 'live' when g.status = 'paper' then 'testing' when g.status = 'standby' then 'standby' else 'retired' end
    from prop_strategies g where g.strategy_key = p_key;
$function$;

do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_setups_page'::regproc);
  v_new := replace(v_def, 'when g.status = ''live'' then ''live'' when g.status = ''off'' then',
                          'when g.status = ''live'' then ''live'' when g.status = ''standby'' then ''standby'' when g.status = ''off'' then');
  if v_new = v_def then raise exception 'patch failed: mb_setups_page'; end if;
  execute v_new;
end $$;

-- Simulator pools include standby strategies.
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_sim_pools'::regproc);
  v_new := replace(v_def, 'where g.status in (''live'', ''paper'')', 'where g.status in (''live'', ''paper'', ''standby'')');
  if v_new = v_def then raise exception 'patch failed: mb_sim_pools'; end if;
  execute v_new;
end $$;

-- ---------------------------------------------------------------- the strategies Stavros named
update public.prop_strategies
   set status = 'standby', updated_at = now(), exec_approved = false,
       status_reason = 'standby (CR-149): below the live bar over 4 years; goes live on its own while a market regime where it has 29+ trades at +0.35R is on'
 where strategy_key in ('ladder_4h', 'h30s3bo', 'd10s2bo', 'd20s3bo', 'd30s2bo', 'd55s2bo', 'donchian_1d') and status = 'paper';

select public.mb_regime_refresh();

-- Daily at 00:20 UTC (5:20 PM Phoenix, after the daily close and before mb_ps_tune at 00:45).
select cron.schedule('mb_regime_gate', '20 0 * * *', 'select public.mb_regime_gate()');
