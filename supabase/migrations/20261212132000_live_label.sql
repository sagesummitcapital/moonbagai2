-- 2026-12-12 Stavros: "no unproven language ... i want this to be finished product". A strategy he runs live is labelled
-- live on member pages, whether or not it has finished the 4-year re-test (that result stays in pub_strategies:
-- validated / retest_trades / retest_avg_r). Paper strategies keep 'testing' (lab list only), off stays 'retired'.
create or replace function public.pub_strategy_stage(p_key text)
returns text language sql stable set search_path = public as $$
  select case when g.status = 'live' then 'live' when g.status = 'paper' then 'testing' else 'retired' end
    from prop_strategies g where g.strategy_key = p_key;
$$;
revoke all on function public.pub_strategy_stage(text) from public, anon, authenticated;
