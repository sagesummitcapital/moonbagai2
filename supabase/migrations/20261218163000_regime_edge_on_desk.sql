-- Stavros 12/18: "4 year tests doesnt make sense, its based on market conditions, it doesnt just work all the time" + the standing Standby rule (CR-149).
-- Gap found: h60s2bo shorts PASS in "BTC trend down, volatility low" (246 trades, +0.41R), but mb_aplus and the EV ranking only read the overall
-- record, so they could never reach him when those conditions return. A strategy+side whose passing regime is ON is now judged on that record.
-- No passing regime is on today, so nothing sent changes today. Sizing, one trade at a time, the trend check and the EV floor are unchanged.
create or replace function public.mb_regime_edge(p_key text, p_side text)
 returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('avg_r', r.avg_r, 'n', r.n, 'win', r.win_pct, 'regime', r.regime_key, 'label', mb_regime_label(r.regime_key))
    from strategy_regimes r, (select mb_regime_state() st) m
   where r.strategy_key = p_key and r.side = p_side and r.verdict = 'pass' and mb_regime_on(r.regime_key, m.st)
   order by r.avg_r desc limit 1;
$$;
revoke all on function public.mb_regime_edge(text, text) from public, anon, authenticated;

do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_aplus(text,text,text)'::regprocedure);
  v_new := replace(v_def, $o$  if v_rule.action = 'block' then v_why$o$, $n$  if mb_regime_edge(p_strategy, p_side) is not null then null;  -- proven in the conditions that are on now
  elsif v_rule.action = 'block' then v_why$n$);
  if v_new = v_def then raise exception 'patch failed: aplus'; end if;
  execute v_new;

  select pg_get_functiondef(oid) into v_def from pg_proc where pronamespace = 'public'::regnamespace and proname = 'mb_setup_rating';
  v_new := replace(v_def, $o$(select (f.n * coalesce(f.m, 0) + 30 * coalesce(s.bt_avg_r, 0)) / (f.n + 30) edge,$o$,
    $n$(select coalesce((mb_regime_edge(s.strategy_key, s.side)->>'avg_r')::numeric, (f.n * coalesce(f.m, 0) + 30 * coalesce(s.bt_avg_r, 0)) / (f.n + 30)) edge,$n$);
  if v_new = v_def then raise exception 'patch failed: rating'; end if;
  execute v_new;

  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$s.strategy_key, s.bt_avg_r, v_rt->>'live_n'$o$,
    $n$s.strategy_key, coalesce(mb_regime_edge(s.strategy_key, s.side)->>'avg_r', s.bt_avg_r::text), v_rt->>'live_n'$n$);
  if v_new = v_def then raise exception 'patch failed: desk'; end if;
  execute v_new;
end $$;
