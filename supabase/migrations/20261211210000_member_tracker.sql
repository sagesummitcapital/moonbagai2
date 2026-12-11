-- Hypothetical profit tracker (Stavros 2026-12-11): every member gets a $10,000 account that takes every A+ setup
-- delivered after they signed up, risking $100 (1R) per trade. The app does the dollar math; this function only
-- returns the member-safe setup rows, built on pub_setup_rows() like the other pub_* functions.
--
-- Tier rules: closed trades are history and are shown in full to everyone (the public scorecard shows them too).
-- Setups that are still live (waiting for entry or in a trade) keep their plan fields only where the tier already
-- sees them live: pro all markets, free BTC only, expired none. Otherwise they come back with the plan masked.
-- Setups that never filled (missed, expired, cancelled) are not trades: counted, not listed.

create or replace function public.pub_tracker(p_tier text, p_since timestamptz) returns jsonb
language plpgsql stable set search_path = public as $$
begin
  if p_tier is null or p_tier not in ('free', 'pro', 'expired') then raise exception 'pub_tracker: tier must be free, pro or expired'; end if;
  if p_since is null then raise exception 'pub_tracker: since is required'; end if;
  return (
    with r as (select * from pub_setup_rows(now()) where grade = 'A+' and created_at >= p_since),
    t as (
      select r.*,
             (r.status in ('working', 'filled') and not (p_tier = 'pro' or (p_tier = 'free' and r.symbol = 'BTC'))) locked
        from r where r.status in ('target', 'stop', 'breakeven', 'time_exit', 'working', 'filled'))
    select jsonb_build_object(
      'as_of', now(), 'tier', p_tier, 'since', p_since,
      'trades', coalesce((select jsonb_agg(jsonb_build_object(
          'id', id, 'stream', stream, 'symbol', symbol, 'group', grp, 'direction', direction, 'strategy', strategy,
          'entry', case when locked then null else entry end, 'stop', case when locked then null else stop end,
          'tp1', case when locked then null else tp1 end, 'plan_r', case when locked then null else plan_r end,
          'status', status, 'outcome_r', outcome_r, 'locked', locked,
          'created_at', created_at, 'filled_at', filled_at, 'resolved_at', resolved_at)
        order by coalesce(resolved_at, filled_at, created_at)) from t), '[]'::jsonb),
      'not_filled', (select count(*) from r where status in ('missed', 'expired', 'cancelled')))
  );
end $$;

revoke execute on function public.pub_tracker(text, timestamptz) from public, anon, authenticated;
grant execute on function public.pub_tracker(text, timestamptz) to service_role;
