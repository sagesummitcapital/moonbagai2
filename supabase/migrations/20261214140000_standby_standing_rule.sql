-- Standing rule (Stavros 2026-12-14 13:50Z): "if a strategy works only in certain market conditions, lets put on standby
-- until those conditions return". Generalizes CR-149 (20261214040000_regime_gate_standby.sql).
--
-- 1) More market conditions. Besides BTC's 30-day move, the desk's existing market tags (lab_regime, from BTC daily):
--    trend up/down/chop (price vs 20/50-day averages) and volatility high/low (20-day vs its 1-year median), alone and
--    combined. 15 conditions per strategy and side.
-- 2) Stricter pass bar, because slicing by many conditions finds flukes: 29+ trades, +0.35R or better, positive in
--    3 of 4 years, BOTH halves of the record positive, and a t-stat of at least sqrt(2 ln trials) (same multiple-testing
--    bar as lab_gate; about 3.4 for ~300 slices). "Either way" BTC moves still need both directions positive.
-- 3) mb_ps_tune: a demotion (live → paper) or a retirement (paper → off) goes to STANDBY instead when the strategy
--    passes in some condition. Daily sweep also moves any testing/retired strategy that passes to standby.
-- 4) mb_regime_gate reads today's conditions straight from live BTC daily candles (no table writes).

alter table public.strategy_regimes
  add column if not exists t_stat numeric,
  add column if not exists h1_avg numeric,
  add column if not exists h2_avg numeric,
  add column if not exists trials integer;

create or replace function public.mb_regime_label(p_key text)
 returns text language sql immutable as $$
  select case
    when p_key = 'btc_up15' then 'BTC up more than 15% over 30 days'
    when p_key = 'btc_down15' then 'BTC down more than 15% over 30 days'
    when p_key = 'btc_big15' then 'BTC moved more than 15% over 30 days, either way'
    when p_key = 'btc_quiet15' then 'BTC within ±15% over 30 days'
    when p_key like 'trend\_%\_vol\_%' then format('BTC trend %s and volatility %s', split_part(p_key, '_', 2), split_part(p_key, '_', 4))
    when p_key like 'trend\_%' then format('BTC trend %s', split_part(p_key, '_', 2))
    when p_key like 'vol\_%' then format('BTC volatility %s', split_part(p_key, '_', 2))
    else p_key end;
$$;

/** Today's market conditions from live BTC daily candles, same formulas as lab_regime_refresh. */
create or replace function public.mb_regime_state()
 returns jsonb language sql stable security definer set search_path to 'public' as $$
  with b as (select ts::date d, c, ln(c / lag(c) over (order by ts)) lr from candles where asset = 'BTC' and tf = '1d' and ts > now() - interval '500 days'),
  w as (select d, c,
          lag(c, 30) over (order by d) c30,
          avg(c) over (order by d rows between 19 preceding and current row) s20,
          avg(c) over (order by d rows between 49 preceding and current row) s50,
          count(*) over (order by d rows between 49 preceding and current row) n50,
          stddev_samp(lr) over (order by d rows between 19 preceding and current row) * sqrt(365::numeric) rv
        from b),
  last as (select * from w order by d desc limit 1)
  select jsonb_build_object('day', l.d, 'btc', l.c, 'r30', round(l.c / nullif(l.c30, 0) - 1, 4),
           'trend', case when l.n50 < 50 then null when l.c > l.s50 and l.s20 > l.s50 then 'up' when l.c < l.s50 and l.s20 < l.s50 then 'down' else 'chop' end,
           'vol', case when l.rv is null then null when l.rv > (select percentile_cont(0.5) within group (order by w2.rv) from w w2 where w2.d < l.d and w2.d >= l.d - 365 and w2.rv is not null) then 'high' else 'low' end,
           'rv20', round(l.rv, 4))
    from last l;
$$;

/** Is condition p_key on, given a state {r30, trend, vol}? */
create or replace function public.mb_regime_on(p_key text, p_state jsonb)
 returns boolean language sql immutable as $$
  select case
    when p_key like 'btc\_%' then mb_regime_active(p_key, (p_state->>'r30')::numeric)
    when p_key like 'trend\_%\_vol\_%' then p_state->>'trend' = split_part(p_key, '_', 2) and p_state->>'vol' = split_part(p_key, '_', 4)
    when p_key like 'trend\_%' then p_state->>'trend' = split_part(p_key, '_', 2)
    when p_key like 'vol\_%' then p_state->>'vol' = split_part(p_key, '_', 2)
    else false end;
$$;

create or replace function public.mb_regime_refresh()
 returns integer language plpgsql security definer set search_path to 'public' as $$
declare v int;
begin
  delete from strategy_regimes;
  with b as (select ts::date d, c / nullif(lag(c, 30) over (order by ts), 0) - 1 r30 from lab_bars_1d where asset = 'BTC'),
  x as (
    select s.strategy_key, s.side, s.r_net, s.fill_at, b.r30, s.regime_trend tr, s.regime_vol vo, g.rt_run
      from lab_rt_signals s join prop_strategies g on g.strategy_key = s.strategy_key and s.run_key = g.rt_run
      left join b on b.d = (s.fill_at::date - 1)
     where s.r_net is not null and not coalesce(g.lab_only, false)),
  t as (
    select x.*, k.regime_key, (x.r30 > 0) up
      from x, unnest(array_remove(array[
        case when r30 > 0.15 then 'btc_up15' end, case when r30 < -0.15 then 'btc_down15' end,
        case when abs(r30) > 0.15 then 'btc_big15' end, case when abs(r30) <= 0.15 then 'btc_quiet15' end,
        case when tr is not null then 'trend_' || tr end, case when vo is not null then 'vol_' || vo end,
        case when tr is not null and vo is not null then 'trend_' || tr || '_vol_' || vo end], null)) k(regime_key)),
  h as (select *, ntile(2) over (partition by strategy_key, side, regime_key order by fill_at) half,
               sum(r_net) over (partition by strategy_key, side, regime_key order by fill_at rows unbounded preceding) cum from t),
  dd as (select strategy_key, side, regime_key, max(peak - cum) max_dd
           from (select *, max(cum) over (partition by strategy_key, side, regime_key order by fill_at rows unbounded preceding) peak from h) a
          group by 1, 2, 3),
  yr as (select strategy_key, side, regime_key, extract(year from fill_at)::int y, count(*) n, avg(r_net) a from t group by 1, 2, 3, 4),
  yy as (select strategy_key, side, regime_key, jsonb_object_agg(y::text, jsonb_build_object('n', n, 'avg_r', round(a, 3))) years,
                count(*) filter (where n >= 5) years_n, count(*) filter (where n >= 5 and a > 0) years_pos
           from yr group by 1, 2, 3),
  agg as (select strategy_key, side, regime_key, max(rt_run) run_key, count(*) n, avg(r_net)::numeric avg_r, 100.0 * avg((r_net > 0)::int) win_pct,
                 (avg(r_net) / nullif(stddev_samp(r_net) / sqrt(count(*)::numeric), 0))::numeric t_stat,
                 avg(r_net) filter (where half = 1) h1, avg(r_net) filter (where half = 2) h2,
                 count(*) filter (where up) up_n, avg(r_net) filter (where up) up_avg,
                 count(*) filter (where not up) down_n, avg(r_net) filter (where not up) down_avg
            from h group by 1, 2, 3),
  tr as (select count(*) trials, greatest(1.65, sqrt(2 * ln(greatest(count(*), 1)::numeric))) t_req from agg),
  v as (select a.*, dd.max_dd, yy.years, yy.years_n, yy.years_pos, tr.trials, tr.t_req
          from agg a join dd using (strategy_key, side, regime_key) join yy using (strategy_key, side, regime_key) cross join tr)
  insert into strategy_regimes (strategy_key, side, regime_key, n, avg_r, win_pct, max_dd_r, years, years_n, years_pos,
                                up_n, up_avg, down_n, down_avg, t_stat, h1_avg, h2_avg, trials, verdict, why, run_key)
  select strategy_key, side, regime_key, n, round(avg_r, 3), round(win_pct, 1), round(max_dd, 1), years, years_n, years_pos,
         up_n, round(up_avg, 3), down_n, round(down_avg, 3), round(t_stat, 2), round(h1, 3), round(h2, 3), trials,
         case when n < 29 then 'too_few'
              when avg_r >= 0.35 and years_pos >= greatest(3, ceil(0.75 * years_n)) and h1 > 0 and h2 > 0 and t_stat >= t_req
                   and (regime_key <> 'btc_big15' or (up_n >= 10 and down_n >= 10 and up_avg > 0 and down_avg > 0)) then 'pass'
              else 'fail' end,
         case when n < 29 then format('%s trades, needs 29', n)
              when avg_r < 0.35 then format('%sR avg, needs +0.35R', round(avg_r, 2))
              when years_pos < greatest(3, ceil(0.75 * years_n)) then format('positive in %s of %s years', years_pos, years_n)
              when not (h1 > 0 and h2 > 0) then format('one half of the record lost: %sR then %sR', round(h1, 2), round(h2, 2))
              when t_stat < t_req then format('could be luck: t %s, needs %s across %s slices tested', round(t_stat, 2), round(t_req, 2), trials)
              when regime_key = 'btc_big15' and not (up_n >= 10 and down_n >= 10 and up_avg > 0 and down_avg > 0)
                then format('only works one way: up %s trades %sR, down %s trades %sR', up_n, round(coalesce(up_avg, 0), 2), down_n, round(coalesce(down_avg, 0), 2))
              else format('%s trades, %sR avg, positive in %s of %s years and in both halves', n, round(avg_r, 2), years_pos, years_n) end,
         run_key
    from v;
  get diagnostics v = row_count;
  return v;
end $$;

/** Daily: refresh, sweep testing/retired strategies that pass somewhere onto standby, then switch standby ↔ live. */
create or replace function public.mb_regime_gate()
 returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_st jsonb := mb_regime_state(); s record; v_sides text[]; v_regime text; v_changes jsonb := '[]'::jsonb; v_rec text; v_where text;
begin
  perform mb_regime_refresh();
  if v_st is null or v_st->>'r30' is null then return jsonb_build_object('error', 'no BTC daily closes'); end if;
  v_where := format('BTC %s%% over 30 days, trend %s, volatility %s', round((v_st->>'r30')::numeric * 100, 1), coalesce(v_st->>'trend', '?'), coalesce(v_st->>'vol', '?'));

  -- standing rule: a testing or retired strategy that works in some market condition waits on standby, not retired
  for s in select g.* from prop_strategies g
            where g.status in ('paper', 'off') and not coalesce(g.lab_only, false) and g.strategy_key <> 'my_plans'
              and exists (select 1 from strategy_regimes r where r.strategy_key = g.strategy_key and r.verdict = 'pass') loop
    select string_agg(format('%s in "%s" (%s trades, %sR)', r.side, mb_regime_label(r.regime_key), r.n, r.avg_r), '; ' order by r.avg_r desc)
      into v_rec from strategy_regimes r where r.strategy_key = s.strategy_key and r.verdict = 'pass';
    update prop_strategies set status = 'standby', updated_at = now(), exec_approved = false,
           status_reason = 'standby (standing rule): works only in certain market conditions: ' || v_rec
     where strategy_key = s.strategy_key;
    insert into desk_journal (author, recorded_by, kind, body) values ('claude', 'claude', 'note',
      format('FOR GROK — PROP ENGINE: "%s" moved %s → STANDBY. Standing rule from Stavros: a strategy that works only in certain market conditions waits on standby until they return. It works: %s. Not sent until then.',
        s.name, case s.status when 'paper' then 'testing' else 'retired' end, v_rec));
    v_changes := v_changes || jsonb_build_object('strategy', s.strategy_key, 'from', s.status, 'to', 'standby');
  end loop;

  for s in select * from prop_strategies where status = 'standby' or (status = 'live' and gate_sides is not null) loop
    select array_agg(distinct r.side order by r.side) into v_sides
      from strategy_regimes r where r.strategy_key = s.strategy_key and r.verdict = 'pass' and mb_regime_on(r.regime_key, v_st);
    select r.regime_key into v_regime
      from strategy_regimes r where r.strategy_key = s.strategy_key and r.verdict = 'pass' and mb_regime_on(r.regime_key, v_st) order by r.avg_r desc limit 1;
    select string_agg(format('%s in "%s": %s trades, %sR avg, %s%% wins', r.side, mb_regime_label(r.regime_key), r.n, r.avg_r, round(r.win_pct)), '; ' order by r.avg_r desc)
      into v_rec from strategy_regimes r where r.strategy_key = s.strategy_key and r.verdict = 'pass' and mb_regime_on(r.regime_key, v_st);
    if v_sides is not null and (s.status = 'standby' or s.gate_sides is distinct from v_sides) then
      update prop_strategies set status = 'live', gate_sides = v_sides, gate_regime = v_regime, gate_changed_at = now(), updated_at = now(),
             status_reason = format('regime gate on: %s (%s)', mb_regime_label(v_regime), v_where)
       where strategy_key = s.strategy_key;
      insert into desk_journal (author, recorded_by, kind, body) values ('claude', 'claude', 'note',
        format('FOR GROK — REGIME GATE ON: "%s" is live again for %s only. Market now: %s. Its 4-year record in these conditions: %s. Its trades now come as PROP TRADE / LADDER notes on those sides; other sides stay tracked, not sent. Sizing and prop rules unchanged. Tell Stavros in one line.',
          s.name, array_to_string(v_sides, ' and '), v_where, v_rec));
      v_changes := v_changes || jsonb_build_object('strategy', s.strategy_key, 'to', 'live', 'sides', v_sides, 'regime', v_regime);
    elsif v_sides is null and s.status = 'live' then
      update prop_strategies set status = 'standby', gate_sides = null, gate_regime = null, gate_changed_at = now(), updated_at = now(),
             exec_approved = false, status_reason = format('regime gate off (%s)', v_where)
       where strategy_key = s.strategy_key;
      insert into desk_journal (author, recorded_by, kind, body) values ('claude', 'claude', 'note',
        format('FOR GROK — REGIME GATE OFF: "%s" is back on STANDBY; its market conditions ended (%s). Still tracked, no longer sent. Trades it already sent are graded to the end. Tell Stavros in one line.',
          s.name, v_where));
      v_changes := v_changes || jsonb_build_object('strategy', s.strategy_key, 'to', 'standby');
    end if;
  end loop;
  return jsonb_build_object('market', v_st, 'changes', v_changes);
end $$;
revoke all on function public.mb_regime_refresh() from public, anon, authenticated;
revoke all on function public.mb_regime_gate() from public, anon, authenticated;

-- mb_ps_tune: demotion or retirement goes to standby when the strategy passes in some market condition.
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_ps_tune'::regproc);
  v_new := replace(v_def,
    '    if v_new is distinct from s.status then',
    $n$    -- standing rule (Stavros 2026-12-14): works only in certain market conditions → standby, not testing/retired
    if v_new in ('paper', 'off') and s.status in ('live', 'paper') and not s.lab_only
       and exists (select 1 from strategy_regimes r where r.strategy_key = s.strategy_key and r.verdict = 'pass') then
      v_new := 'standby';
      v_why := coalesce(v_why, '') || '; it still works in certain market conditions, so it waits on standby until they return';
    end if;
    if v_new is distinct from s.status then$n$);
  v_new := replace(v_new,
    $o$exec_approved = case when v_new <> 'live' then false else exec_approved end$o$,
    $n$exec_approved = case when v_new <> 'live' then false else exec_approved end,
        gate_sides = case when v_new <> 'live' then null else gate_sides end, gate_regime = case when v_new <> 'live' then null else gate_regime end$n$);
  v_new := replace(v_new,
    $o$case when v_new = 'live' then 'Its trades now come to you as PROP TRADE notes; relay them to Stavros.' else 'Its trades are still tracked, but no longer sent to Stavros.' end$o$,
    $n$case when v_new = 'live' then 'Its trades now come to you as PROP TRADE notes; relay them to Stavros.' when v_new = 'standby' then 'On STANDBY: tracked, not sent; the daily regime gate turns it back on when its market conditions return.' else 'Its trades are still tracked, but no longer sent to Stavros.' end$n$);
  if v_new = v_def or v_new not like '%standing rule (Stavros 2026-12-14)%' or v_new not like '%gate_sides = case when v_new%' or v_new not like '%On STANDBY: tracked%' then
    raise exception 'patch failed: mb_ps_tune';
  end if;
  execute v_new;
end $$;

-- Gate before tune each evening: 00:20 UTC gate, 00:45 tune (unchanged).
select public.mb_regime_refresh();
