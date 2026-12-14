-- Stavros 2026-12-14: "have tracker show live trades. essentially it should flow from setup > active/invalidated > closed".
-- pub_tracker rows now carry % of entry, measured from the fill (see 20261214160000_trade_pct_profit_drawdown.sql):
--   pnl_pct (now, or at close, signed) · mfe_pct (profit: best move for it) · mae_pct (drawdown: worst against it, capped at the stop)
-- Signal rows read the stored numbers (kept live every 15 minutes). Level (A+ limit) rows are worked out from 15m candles.
-- Also returns the never-filled setups with their stage, so the page can show Setup → Active / Invalidated → Closed.

create or replace function public.pub_trade_pct(p_id text, p_stream text)
 returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case
    when p_stream = 'signal' then (
      select jsonb_build_object('pnl_pct', p.pnl_pct, 'mfe_pct', p.mfe_pct, 'mae_pct', p.mae_pct)
        from prop_signals p where p.signal_id = p_id and p.filled_at is not null)
    else (
      -- fill bar included (fills are stamped at the bar open); profit/drawdown never smaller than the closing move
      select jsonb_build_object('pnl_pct', z.pnl,
               'mfe_pct', case when z.mfe is null and z.pnl is null then null else greatest(coalesce(z.mfe, 0), coalesce(z.pnl, 0)) end,
               'mae_pct', case when z.mae is null and z.pnl is null then null else greatest(coalesce(z.mae, 0), -coalesce(z.pnl, 0)) end)
        from (
      select round(case when o.resolved_at is not null then o.outcome_r * u.unit
                                     else d.dir * ((select c.c from candles c where c.asset = o.symbol and c.tf = '15m' order by c.ts desc limit 1) - u.px) / u.px * 100 end, 2) pnl,
               round(greatest(0, case when d.dir = 1 then x.hi - u.px else u.px - x.lo end) / u.px * 100, 2) mfe,
               round(case when o.outcome = 'stop' then u.unit
                                     else least(u.unit, greatest(0, case when d.dir = 1 then u.px - x.lo else x.hi - u.px end) / u.px * 100) end, 2) mae
        from limit_orders o
        cross join lateral (select case when o.direction = 'long' then 1 else -1 end dir) d
        cross join lateral (select coalesce(o.fill_price, o.limit_price) px, abs(coalesce(o.fill_price, o.limit_price) - o.stop) / coalesce(o.fill_price, o.limit_price) * 100 unit) u
        cross join lateral (select max(c.h) hi, min(c.l) lo from candles c where c.asset = o.symbol and c.tf = '15m'
                              and c.ts >= o.filled_at and c.ts <= coalesce(o.resolved_at, now())) x
       where o.limit_id = p_id and o.filled_at is not null) z)
  end;
$$;

create or replace function public.pub_tracker(p_tier text, p_since timestamp with time zone)
 returns jsonb language plpgsql stable set search_path to 'public' as $function$
begin
  if p_tier is null or p_tier not in ('free', 'pro', 'expired') then raise exception 'pub_tracker: tier must be free, pro or expired'; end if;
  if p_since is null then raise exception 'pub_tracker: since is required'; end if;
  return (
    with r as (select * from pub_setup_rows(now()) where grade = 'A+' and created_at >= p_since),
    t as (
      select r.*,
             (r.status in ('working', 'filled') and not (p_tier = 'pro' or (p_tier = 'free' and r.symbol = 'BTC'))) locked,
             case when r.filled_at is not null then pub_trade_pct(r.id, r.stream) end pct
        from r where r.status in ('target', 'stop', 'breakeven', 'time_exit', 'working', 'filled'))
    select jsonb_build_object(
      'as_of', now(), 'tier', p_tier, 'since', p_since,
      'trades', coalesce((select jsonb_agg(jsonb_build_object(
          'id', id, 'stream', stream, 'symbol', symbol, 'group', grp, 'direction', direction, 'strategy', strategy,
          'entry', case when locked then null else entry end, 'stop', case when locked then null else stop end,
          'tp1', case when locked then null else tp1 end, 'plan_r', case when locked then null else plan_r end,
          'status', status, 'outcome_r', outcome_r, 'locked', locked,
          'created_at', created_at, 'expires_at', expires_at, 'filled_at', filled_at, 'resolved_at', resolved_at,
          'pnl_pct', pct->'pnl_pct', 'mfe_pct', pct->'mfe_pct', 'mae_pct', pct->'mae_pct',
          -- live R for an open trade: % now ÷ stop distance %, shown only when the levels are visible
          'r_now', case when status = 'filled' and not locked and entry is not null and stop is not null and entry <> stop
                        then round((pct->>'pnl_pct')::numeric / (abs(entry - stop) / entry * 100), 2) end)
        order by coalesce(resolved_at, filled_at, created_at)) from t), '[]'::jsonb),
      'not_filled', (select count(*) from r where status in ('missed', 'expired', 'cancelled')),
      'skipped', coalesce((select jsonb_agg(jsonb_build_object(
          'id', id, 'symbol', symbol, 'direction', direction, 'status', status, 'created_at', created_at, 'resolved_at', resolved_at)
        order by created_at desc) from r where status in ('missed', 'expired', 'cancelled')), '[]'::jsonb))
  );
end $function$;
