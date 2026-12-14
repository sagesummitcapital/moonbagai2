-- Growth metrics (journal #1621, Stavros 2026-12-13: "a full dashboard for metrics that i can review as user count grows")
-- and the prop eval Monte Carlo simulator (CR-147, journal #1604: "i want a prop eval simulator").
--
-- 1) members: where each sign-up came from (first touch: utm tags, referrer, landing page) and its current monthly value.
-- 2) member_activity: one row per member per active day (written by getMember on member pages) for activation, WAU and cohorts.
-- 3) member_billing_events: append-only log of plan changes written by the Stripe webhook (new MRR, churned MRR, churn count).
-- 4) mb_sim_pools(): R-multiples per strategy for the simulator (4-year re-test + forward graded), plus his real prop trades.
-- Read-only for the trading side: nothing here touches strategies, signals, orders or prop rules.

alter table public.members
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists signup_referrer text,
  add column if not exists signup_landing text,
  add column if not exists mrr_usd numeric,
  add column if not exists last_seen_at timestamptz;

create table if not exists public.member_activity (
  member_id text not null,
  day date not null,
  hits integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (member_id, day)
);
alter table public.member_activity enable row level security;

create or replace function public.mb_touch_member(p_member text)
 returns void
 language sql
 security definer
 set search_path to 'public'
as $$
  insert into member_activity (member_id, day) values (p_member, (now() at time zone 'America/Phoenix')::date)
  on conflict (member_id, day) do update set hits = member_activity.hits + 1, last_at = now();
  update members set last_seen_at = now() where clerk_user_id = p_member;
$$;
revoke all on function public.mb_touch_member(text) from public, anon, authenticated;

create table if not exists public.member_billing_events (
  id bigserial primary key,
  member_id text not null,
  subscription_id text,
  kind text not null check (kind in ('new', 'churn', 'change')),
  price_id text,
  status text,
  mrr_before numeric,
  mrr_after numeric,
  stripe_event_id text,
  at timestamptz not null default now()
);
create index if not exists member_billing_events_at on public.member_billing_events (at);
alter table public.member_billing_events enable row level security;

-- R pools for the prop eval simulator. One row per strategy that is live or paper, plus 'my_prop' (his real prop trades).
-- rt  = the strategy's 4-year re-test run (realistic fills, net of costs), fwd = forward-graded live signals (not backtest).
create or replace function public.mb_sim_pools()
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $$
  select jsonb_build_object(
    'as_of', now(),
    'strategies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'key', g.strategy_key, 'name', g.name, 'status', g.status, 'validation', g.validation,
        'rt', coalesce((select jsonb_agg(round(s.r_net, 3) order by s.fill_at) from lab_rt_signals s
                         where s.run_key = g.rt_run and s.strategy_key = g.strategy_key and s.r_net is not null), '[]'::jsonb),
        'rt_days', (select greatest(1, extract(epoch from max(s.fill_at) - min(s.fill_at)) / 86400) from lab_rt_signals s
                     where s.run_key = g.rt_run and s.strategy_key = g.strategy_key and s.r_net is not null),
        'fwd', coalesce((select jsonb_agg(round(p.r_net, 3) order by p.filled_at) from prop_signals p
                          where p.strategy_key = g.strategy_key and not p.is_backtest and p.r_net is not null), '[]'::jsonb),
        'fwd_days', (select greatest(1, extract(epoch from now() - min(p.filled_at)) / 86400) from prop_signals p
                      where p.strategy_key = g.strategy_key and not p.is_backtest and p.r_net is not null)
      ) order by g.status, g.strategy_key)
      from prop_strategies g
      where g.status in ('live', 'paper') and not coalesce(g.lab_only, false)), '[]'::jsonb),
    'my_prop', jsonb_build_object(
      'r', coalesce((select jsonb_agg(round(t.r_multiple, 3) order by t.closed_at) from trades t
                      where t.prop_account_id is not null and t.closed_at is not null and t.r_multiple is not null), '[]'::jsonb),
      'days', (select greatest(1, extract(epoch from now() - min(t.opened_at)) / 86400) from trades t
                where t.prop_account_id is not null and t.closed_at is not null and t.r_multiple is not null)),
    'accounts', coalesce((select jsonb_agg(jsonb_build_object(
        'account_id', a.account_id, 'program', a.program, 'stage', a.stage, 'starting_balance', a.starting_balance,
        'profit_target_pct', a.profit_target_pct, 'max_daily_loss_pct', a.max_daily_loss_pct, 'daily_loss_basis', a.daily_loss_basis,
        'max_drawdown_pct', a.max_drawdown_pct, 'drawdown_type', a.drawdown_type, 'min_trading_days', a.min_trading_days,
        'time_limit_days', a.time_limit_days, 'profit_split_pct', a.profit_split_pct, 'fee_paid', a.fee_paid) order by a.opened_at desc nulls last)
      from prop_accounts a), '[]'::jsonb)
  );
$$;
revoke all on function public.mb_sim_pools() from public, anon, authenticated;

-- A Stripe retry of the same event must not log the same plan change twice.
create unique index if not exists member_billing_events_event on public.member_billing_events (stripe_event_id, member_id) where stripe_event_id is not null;
