-- CR-177 (Stavros 12/23: "yes, but only for strategies with at least 30 trades of history"; "i want to capture these big moves").
-- 1) Market-type pass bar: 30+ tested trades, +0.10R avg (was 29 / +0.35R), both halves positive, positive in at least half the years,
--    t >= 1.65 (was sqrt(2 ln slices) ~3.4). btc_big15 still has to work both ways.
-- 2) Most specific market wins: a side is not on if the exact trend+volatility type on now has 30+ trades and is below +0.10R.
-- 3) Paper blocks win over the market-type record (unchanged rule from him: negative paper strategies stay blocked).
-- 4) A+ config +0.10R / 30 trades; desk EV floor +0.20R -> +0.10R.
-- 5) Pump-fade shorts (rf4h_pump, rf1h_pump) enter the roster on standby so the gate judges them like the rest.
-- Uptrend longs (rs4h_bo, ladder_4h, h30s3bo, daily breakouts) now switch on when BTC's trend turns up, not only at +15%.
update public.prop_aplus_config set min_edge = 0.10, min_n = 30, updated_at = now() where id = 1;
update public.prop_strategies set lab_only = false, status = 'standby', updated_at = now(),
       status_reason = 'CR-177: on the roster; the market gate decides when it sends'
 where strategy_key in ('rf4h_pump', 'rf1h_pump');

do $$
declare v_def text; v_new text;
begin
  -- 1) refresh: new pass bar
  v_def := pg_get_functiondef('public.mb_regime_refresh'::regproc);
  v_new := replace(v_def, $o$case when n < 29 then 'too_few'
              when avg_r >= 0.35 and years_pos >= greatest(3, ceil(0.75 * years_n)) and h1 > 0 and h2 > 0 and t_stat >= t_req$o$,
$n$case when n < 30 then 'too_few'
              when avg_r >= 0.10 and years_pos >= ceil(0.5 * years_n) and h1 > 0 and h2 > 0 and t_stat >= 1.65$n$);
  if v_new = v_def then raise exception 'patch failed: refresh verdict'; end if;
  v_def := v_new;
  v_new := replace(v_def, $o$case when n < 29 then format('%s trades, needs 29', n)
              when avg_r < 0.35 then format('%sR avg, needs +0.35R', round(avg_r, 2))
              when years_pos < greatest(3, ceil(0.75 * years_n)) then format('positive in %s of %s years', years_pos, years_n)$o$,
$n$case when n < 30 then format('%s trades, needs 30', n)
              when avg_r < 0.10 then format('%sR avg, needs +0.10R', round(avg_r, 2))
              when years_pos < ceil(0.5 * years_n) then format('positive in %s of %s years', years_pos, years_n)$n$);
  if v_new = v_def then raise exception 'patch failed: refresh why'; end if;
  v_def := v_new;
  v_new := replace(v_def, $o$when t_stat < t_req then format('could be luck: t %s, needs %s across %s slices tested', round(t_stat, 2), round(t_req, 2), trials)$o$,
                          $n$when t_stat < 1.65 then format('could be luck: t %s, needs 1.65', round(t_stat, 2))$n$);
  if v_new = v_def then raise exception 'patch failed: refresh t'; end if;
  execute v_new;

  -- 2) gate: most specific market wins; paper-blocked strategies never switch on
  v_def := pg_get_functiondef('public.mb_regime_gate'::regproc);
  v_new := replace(v_def, $o$and r.verdict = 'pass' and mb_regime_on(r.regime_key, v_st);
    select r.regime_key into v_regime$o$,
$n$and r.verdict = 'pass' and mb_regime_on(r.regime_key, v_st)
         and not exists (select 1 from strategy_regimes q where q.strategy_key = r.strategy_key and q.side = r.side and q.n >= 30 and q.avg_r < 0.10
                           and q.regime_key like 'trend\_%\_vol\_%' and mb_regime_on(q.regime_key, v_st))
         and not exists (select 1 from prop_filter_rules f where f.kind = 'strategy' and f.value = s.strategy_key and f.active and f.action = 'block');
    select r.regime_key into v_regime$n$);
  if v_new = v_def then raise exception 'patch failed: gate sides'; end if;
  v_def := v_new;
  v_new := replace(v_def, $o$and r.verdict = 'pass' and mb_regime_on(r.regime_key, v_st) order by r.avg_r desc limit 1;$o$,
$n$and r.verdict = 'pass' and mb_regime_on(r.regime_key, v_st) and r.side = any (coalesce(v_sides, '{}')) order by r.avg_r desc limit 1;$n$);
  if v_new = v_def then raise exception 'patch failed: gate regime'; end if;
  v_def := v_new;
  v_new := replace(v_def, $o$and r.verdict = 'pass' and mb_regime_on(r.regime_key, v_st);
    if v_sides$o$, $n$and r.verdict = 'pass' and mb_regime_on(r.regime_key, v_st) and r.side = any (coalesce(v_sides, '{}'));
    if v_sides$n$);
  if v_new = v_def then raise exception 'patch failed: gate rec'; end if;
  v_def := v_new;
  v_new := replace(v_def, $o$Its 4-year record in these conditions$o$, $n$Its tested record in these conditions (CR-177 bar: 30+ trades, +0.10R)$n$);
  v_def := v_new;
  -- retired strategies stay retired; only ones on paper can move to standby
  v_new := replace(v_def, $o$where g.status in ('paper', 'off') and$o$, $n$where g.status = 'paper' and$n$);
  if v_new = v_def then raise exception 'patch failed: gate retired'; end if;
  execute v_new;

  -- 2b) edge used by A+, rating and desk text: same most-specific rule
  v_def := pg_get_functiondef('public.mb_regime_edge(text,text)'::regprocedure);
  v_new := replace(v_def, $o$and r.verdict = 'pass' and mb_regime_on(r.regime_key, m.st)$o$,
$n$and r.verdict = 'pass' and mb_regime_on(r.regime_key, m.st)
     and not exists (select 1 from strategy_regimes q where q.strategy_key = r.strategy_key and q.side = r.side and q.n >= 30 and q.avg_r < 0.10
                       and q.regime_key like 'trend\_%\_vol\_%' and mb_regime_on(q.regime_key, m.st))$n$);
  if v_new = v_def then raise exception 'patch failed: edge'; end if;
  execute v_new;

  -- 3) A+: a paper block wins over a market-type record
  v_def := pg_get_functiondef('public.mb_aplus(text,text,text)'::regprocedure);
  v_new := replace(v_def, $o$  if mb_regime_edge(p_strategy, p_side) is not null then null;  -- proven in the conditions that are on now
  elsif v_rule.action = 'block' then v_why := v_why || format('%s paper record %sR over %s trades', p_strategy, v_rule.avg_r, v_rule.n);$o$,
$n$  if v_rule.action = 'block' then v_why := v_why || format('%s paper record %sR over %s trades', p_strategy, v_rule.avg_r, v_rule.n);  -- CR-177: paper blocks win
  elsif mb_regime_edge(p_strategy, p_side) is not null then null;  -- proven in the conditions that are on now$n$);
  if v_new = v_def then raise exception 'patch failed: aplus'; end if;
  execute v_new;

  -- 4) desk EV floor
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$continue when coalesce(s.ev, 0) < 0.20;  -- CR-167: not worth his attention below +0.20R expected$o$,
                          $n$continue when coalesce(s.ev, 0) < 0.10;  -- CR-177: +0.10R expected (was +0.20R)$n$);
  if v_new = v_def then raise exception 'patch failed: desk ev'; end if;
  execute v_new;
end $$;

select mb_regime_gate();
