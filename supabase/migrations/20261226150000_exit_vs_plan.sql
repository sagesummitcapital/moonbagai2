-- Stavros 12/26: "i will let runners run, but if we hit support/resistance, i may close position depending on my view of market.
-- this shouldnt be a rule break but lets track me vs target".
-- Each closed Breakout trade that came from a desk setup, next to what the same setup did held to its stop/target
-- (the paper grade of the signal). his_r is the price R of his real exit; plan_r is null while the held version is still open.
create or replace view public.v_prop_exit_vs_plan as
select t.trade_id, t.prop_account_id, t.symbol, t.direction, t.entry, t.stop, t.target, t.exit_price, t.closed_at, t.exit_reason,
       t.realized_pnl, t.risk_dollars, t.r_multiple as his_r,
       p.signal_id, p.strategy_key, p.status as plan_status, p.r_net as plan_r,
       round(t.r_multiple - p.r_net, 2) as his_edge_r,
       case when p.r_net is not null and t.risk_dollars is not null then round((t.r_multiple - p.r_net) * t.risk_dollars, 2) end as his_edge_usd
  from public.trades t
  join public.prop_signals p on p.signal_id = substring(t.origin_notes from '(PS-[0-9]{6}-[0-9]{4}-[A-Z0-9]+-[A-Z0-9]+)')
 where t.venue = 'breakout' and t.status = 'closed';
revoke all on public.v_prop_exit_vs_plan from anon, authenticated;
