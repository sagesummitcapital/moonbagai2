-- Stavros 12/15: "send me all a+ setups, but give them a rating and a way to rank them".
-- Rating 0-100, three parts, all from data the desk already has:
--   edge (0-60): the strategy's forward record (fair-graded, last 180 days) blended with its tested average
--                (30-trade prior: e = (n*live + 30*tested)/(n+30)); 0.60R or better = full 60.
--   agreement (0-20): how many INDEPENDENT strategy families called the same coin + side on the same candle
--                (all the 4H/daily breakout variants count as one family; 1 = 0, 2 = 10, 3+ = 20).
--                Counting clones looked strong (3+ strategies +0.91R vs 1 strategy -0.13R) but inside h30s2bo alone
--                more clones did not help (2: +1.23R n=8, 3: +0.48R n=10), so only other families count. Thin evidence (n=3).
--   distance (0-20): how close price is to the limit now (at the limit = 20, 3% or more away = 0).
create or replace function public.mb_setup_rating(p_signal_id text)
 returns jsonb language sql stable security definer set search_path to 'public' as $$
  with s as (select p.*, g.bt_avg_r from prop_signals p join prop_strategies g using (strategy_key) where p.signal_id = p_signal_id),
  f as (select count(q.r_net) n, avg(q.r_net) m from prop_signals q, s
         where q.strategy_key = s.strategy_key and not q.is_backtest and q.r_net is not null and q.signal_at > now() - interval '180 days'),
  e as (select (f.n * coalesce(f.m, 0) + 30 * coalesce(s.bt_avg_r, 0)) / (f.n + 30) edge, f.n, f.m from f, s),
  k as (select count(distinct case when q.strategy_key ~ '^(h[0-9]+s[0-9]+bo|d[0-9]+s[0-9]+bo|breakout_4h|donchian_1d|monday_breakout)$' then 'breakout' else q.strategy_key end) agree
          from prop_signals q, s where not q.is_backtest and q.coin = s.coin and q.side = s.side and q.bar_ts = s.bar_ts),
  d as (select abs(s.entry - c.c) / s.entry * 100 dist from s, lateral (select c.c from candles c where c.asset = s.coin and c.tf = '15m' order by c.ts desc limit 1) c)
  select jsonb_build_object(
    'rating', round(60 * greatest(0, least(1, e.edge / 0.6))) + case when k.agree >= 3 then 20 when k.agree = 2 then 10 else 0 end
              + round(20 * greatest(0, 1 - coalesce(d.dist, 3) / 3)),
    'edge_pts', round(60 * greatest(0, least(1, e.edge / 0.6))), 'edge_r', round(e.edge, 3), 'live_n', e.n, 'live_avg', round(e.m, 3),
    'agree', k.agree, 'agree_pts', case when k.agree >= 3 then 20 when k.agree = 2 then 10 else 0 end,
    'dist_pct', round(d.dist, 2), 'dist_pts', round(20 * greatest(0, 1 - coalesce(d.dist, 3) / 3)))
  from e, k left join d on true;
$$;
revoke all on function public.mb_setup_rating(text) from public, anon, authenticated;
