-- Stavros 2026-12-14: "i want a tracker for trades i actually take, which i will send to grok as i have been" / "i want both".
-- His own trades (what Grok logs: limits via /api/moonbag/limits, fills and closes via /api/moonbag/trades), in the same
-- flow as the member Profit tracker: Setup → Active / Invalidated → Closed. Leverage (BloFin) and prop (Breakout) only;
-- long-term holds keep their own tab.
--   Setup        his limit orders (own or Moonbag picks he placed) not filled yet and not expired
--   Invalidated  those limits cancelled or expired without a fill (last p_days)
--   Active       trades open now: Now %, Profit %, Drawdown % (from the fill, % of entry), R now, $ now
--   Closed       trades closed in the last p_days: R, $ (net of fees), Closed %, Profit %, Drawdown %
-- Profit/drawdown come from 15m candles between open and close (coins Moonbag tracks); drawdown capped at the stop.

create or replace function public.mb_my_trade_flow(p_days int default 30)
 returns jsonb language sql stable security definer set search_path to 'public' as $$
  with t as (
    select tr.*, case when tr.direction = 'short' then -1 else 1 end d,
           (select c.c from candles c where c.asset = tr.symbol and c.tf = '15m' order by c.ts desc limit 1) px
      from trades tr
     where tr.venue in ('blofin', 'breakout')
       and (tr.status = 'open' or (tr.status = 'closed' and tr.closed_at > now() - make_interval(days => p_days)))),
  m as (
    select t.*, x.hi, x.lo,
           case when t.stop is not null and t.entry > 0 and t.stop <> t.entry then abs(t.entry - t.stop) / t.entry * 100 end unit
      from t
      left join lateral (select max(c.h) hi, min(c.l) lo from candles c
                          where c.asset = t.symbol and c.tf = '15m' and t.opened_at is not null
                            and c.ts >= date_trunc('hour', t.opened_at) and c.ts <= coalesce(t.closed_at, now())) x on true),
  p as (
    select m.*,
           round(case when m.status = 'closed' and m.exit_price is not null then m.d * (m.exit_price - m.entry) / m.entry * 100
                      when m.status = 'open' and m.px is not null then m.d * (m.px - m.entry) / m.entry * 100 end, 2) pnl_pct,
           round(greatest(0, case when m.d = 1 then m.hi - m.entry else m.entry - m.lo end) / m.entry * 100, 2) mfe_raw,
           round(greatest(0, case when m.d = 1 then m.entry - m.lo else m.hi - m.entry end) / m.entry * 100, 2) mae_raw
      from m),
  q as (
    select p.*,
           case when p.hi is null and p.pnl_pct is null then null else greatest(coalesce(p.mfe_raw, 0), coalesce(p.pnl_pct, 0)) end mfe_pct,
           case when p.hi is null and p.pnl_pct is null then null
                else least(coalesce(p.unit, 1e9), greatest(coalesce(p.mae_raw, 0), -coalesce(p.pnl_pct, 0))) end mae_pct
      from p),
  trade_json as (
    select q.status, coalesce(q.closed_at, q.opened_at, q.created_at) sort_at, jsonb_build_object(
      'id', q.trade_id, 'venue', q.venue, 'account', q.prop_account_id, 'symbol', q.symbol, 'side', q.direction,
      'entry', q.entry, 'stop', coalesce(q.current_stop, q.stop), 'first_stop', q.stop, 'target', coalesce(q.current_tp1, q.tp1, q.target),
      'opened_at', q.opened_at, 'closed_at', q.closed_at, 'origin', q.origin, 'exit', q.exit_price, 'exit_reason', q.exit_reason,
      'price', case when q.status = 'open' then q.px end,
      'pnl_pct', q.pnl_pct, 'mfe_pct', q.mfe_pct, 'mae_pct', q.mae_pct,
      'r', case when q.status = 'closed' then coalesce(q.r_multiple, round(q.pnl_pct / q.unit, 2)) else round(q.pnl_pct / q.unit, 2) end,
      'usd', case when q.status = 'closed' then round(q.realized_pnl - coalesce(q.fees, 0), 2)
                  when q.px is not null and coalesce(q.qty_open, q.quantity) is not null then round(q.d * (q.px - q.entry) * coalesce(q.qty_open, q.quantity) + coalesce(q.banked_pnl, 0), 2)
                  when q.risk_dollars is not null and q.unit is not null then round(q.pnl_pct / q.unit * q.risk_dollars, 2) end,
      'risk_usd', q.risk_dollars) j
      from q),
  lim as (
    select o.*, (o.status in ('cancelled', 'expired') or (o.expires_at is not null and o.expires_at <= now())) dead
      from limit_orders o
     where o.origin in ('own', 'moonbag') and o.filled_at is null and o.trade_id is null
       and o.status not in ('filled', 'closed')
       and (o.status not in ('cancelled', 'expired') or o.updated_at > now() - make_interval(days => p_days))),
  lim_json as (
    select dead, coalesce(case when dead then o.updated_at end, o.created_at) sort_at, jsonb_build_object(
      'id', o.limit_id, 'venue', o.venue, 'symbol', o.symbol, 'side', o.direction, 'origin', o.origin,
      'entry', o.limit_price, 'stop', coalesce(o.current_stop, o.stop), 'target', o.tp1, 'plan_r', o.plan_r, 'grade', o.grade,
      'created_at', o.created_at, 'expires_at', o.expires_at, 'status', o.status, 'notes', left(coalesce(o.notes, o.reasoning, ''), 160),
      'why', case when o.status = 'cancelled' then 'cancelled' when dead then 'expired unfilled' end,
      'price', (select c.c from candles c where c.asset = o.symbol and c.tf = '15m' order by c.ts desc limit 1)) j
      from lim o)
  select jsonb_build_object(
    'as_of', now(), 'days', p_days,
    'setup', coalesce((select jsonb_agg(j order by sort_at desc) from lim_json where not dead), '[]'::jsonb),
    'active', coalesce((select jsonb_agg(j order by sort_at desc) from trade_json where status = 'open'), '[]'::jsonb),
    'invalidated', coalesce((select jsonb_agg(j order by sort_at desc) from lim_json where dead), '[]'::jsonb),
    'closed', coalesce((select jsonb_agg(j order by sort_at desc) from trade_json where status = 'closed'), '[]'::jsonb));
$$;
revoke all on function public.mb_my_trade_flow(int) from public, anon, authenticated;
