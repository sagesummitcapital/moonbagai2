-- Profit tracker: also list the A+ setups that never became trades (missed, expired, cancelled), so a member can see
-- every A+ setup posted since sign-up, not only the ones that filled. Symbol, side, outcome and time only: these are
-- finished, so no tier masking is needed. Otherwise identical to 20261211210000_member_tracker.sql.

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
      'not_filled', (select count(*) from r where status in ('missed', 'expired', 'cancelled')),
      'skipped', coalesce((select jsonb_agg(jsonb_build_object(
          'id', id, 'symbol', symbol, 'direction', direction, 'status', status, 'created_at', created_at, 'resolved_at', resolved_at)
        order by created_at desc) from r where status in ('missed', 'expired', 'cancelled')), '[]'::jsonb))
  );
end $$;

revoke execute on function public.pub_tracker(text, timestamptz) from public, anon, authenticated;
grant execute on function public.pub_tracker(text, timestamptz) to service_role;
