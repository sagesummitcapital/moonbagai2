-- A+ prop-size rule on the re-test (Stavros 2026-12-11 22:26Z: "fix it - use best judgement").
-- Before: a live strategy was A+-eligible if its old in-sample backtest showed >= 0.35R over 29+ trades, or if mb_filter_learn
--         had an 'allow' rule (20+ paper trades at +0.15R, which is mostly noise). Learned strategy 'block' rules also applied.
-- After:  a live strategy is A+-eligible only if it PASSED the fill-realistic 4-year re-test (prop_strategies.rt_verdict = 'pass').
--         Strategy-level allow/block rules no longer decide A+ (mb_ps_tune now pauses a strategy whose forward record is clearly negative).
--         Unchanged: the $ size itself, the daily-trend check, money-flow check, learned side/trend/flow/session/coin blocks, all account locks.
do $do$
declare d text; o text;
begin
  d := pg_get_functiondef('public.mb_aplus(text,text,text)'::regprocedure); o := d;
  d := regexp_replace(d,
    $r$select \* into v_rule from prop_filter_rules where kind = 'strategy' and value = p_strategy and active;.*?c\.min_n\); end if;$r$,
    $s$if g.status = 'live' and coalesce(g.rt_verdict, '') <> 'pass' then
    v_why := v_why || format('%s has not passed the 4-year re-test (A+ needs a validated strategy)', p_strategy); end if;$s$, 's');
  if d = o or position('4-year re-test' in d) = 0 then raise exception 'mb_aplus patch did not apply'; end if;
  execute d;

  d := pg_get_functiondef('public.mb_hourly_setups()'::regprocedure); o := d;
  d := replace(d, '(A+ only: +0.35R/29+ record, trend and money flow OK)', '(A+ only: strategy validated on the 4-year re-test, trend and money flow OK)');
  if d = o then raise exception 'mb_hourly_setups text patch did not apply'; end if;
  execute d;
end $do$;
