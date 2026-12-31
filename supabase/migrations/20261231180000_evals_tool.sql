-- Private prop-eval tool v1 (Grok scope #2617-#2622; Stavros 2026-12-31: own use plus 2 family members, build it).
-- Additive only: new evals_* tables, two read-only helpers and a private screenshot bucket. Nothing here writes to, or is
-- read by, the live desk (prop_orders, prop_accounts, mb_limit_desk): 10K-2's alerts and sizing do not change.
-- Undo: drop table evals_payouts, evals_cards, evals_proofs, evals_accounts, evals_people, evals_strategy_pause cascade;
--       drop function evals_candidates(), evals_watch(text[]), evals_gate(), evals_pause_refresh().

-- Invited people (the owner needs no row). The invite link holds a random token; only its SHA-256 is stored.
create table if not exists evals_people (
  id bigint generated always as identity primary key,
  label text not null,
  token_hash text not null unique,
  member_id text unique,
  created_at timestamptz not null default now(),
  joined_at timestamptz,
  ack_at timestamptz,          -- read and accepted the plain-English intro, including Breakout's rule on third-party ideas
  revoked_at timestamptz
);

create table if not exists evals_accounts (
  id bigint generated always as identity primary key,
  member_id text not null,
  plan text not null default 'classic' check (plan in ('classic')),
  size numeric not null default 10000 check (size in (10000)),
  stage text not null default 'evaluation' check (stage in ('evaluation', 'passed', 'funded', 'breached', 'closed')),
  start_balance numeric not null,
  split_pct numeric not null default 80 check (split_pct in (80, 90)),
  fee_paid numeric not null default 0,
  rev integer not null default 0,             -- optimistic lock: two orders can never be sized from the same room
  created_at timestamptz not null default now(),
  stage_at timestamptz not null default now()
);
create unique index if not exists evals_one_live_account on evals_accounts (member_id) where stage in ('evaluation', 'passed', 'funded');

create table if not exists evals_cards (
  id bigint generated always as identity primary key,
  account_id bigint not null references evals_accounts(id),
  signal_id text not null,
  strategy_key text not null,
  coin text not null, side text not null check (side in ('long', 'short')),
  entry numeric not null, stop numeric not null, tp numeric not null,
  qty numeric not null, risk_usd numeric not null, worst_usd numeric not null, leverage numeric not null,
  stage text not null default 'evaluation',
  good_until timestamptz not null,
  status text not null check (status in ('placed', 'filled', 'closed', 'cancelled', 'skipped')),
  created_at timestamptz not null default now(),
  filled_at timestamptz, filled_qty numeric, bracket_ok boolean, fill_shot text,
  closed_at timestamptz, pnl numeric, reason text,
  unique (account_id, signal_id)              -- one card per setup: "I placed it" counts once
);
create index if not exists evals_cards_open on evals_cards (status) where status in ('placed', 'filled');

-- Every balance the tool uses. Only confirmed rows count; the owner confirms them by hand in v1.
create table if not exists evals_proofs (
  id bigint generated always as identity primary key,
  account_id bigint not null references evals_accounts(id),
  kind text not null check (kind in ('start', 'daily', 'close', 'funded', 'payout')),
  balance numeric not null, equity numeric not null,
  shot text, card_id bigint references evals_cards(id), warn text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz, note text
);
create index if not exists evals_proofs_acct on evals_proofs (account_id, created_at desc);

create table if not exists evals_payouts (
  id bigint generated always as identity primary key,
  account_id bigint not null references evals_accounts(id),
  gross numeric not null check (gross > 0), net numeric not null check (net > 0),
  requested_at timestamptz not null default now(), received_at timestamptz
);

-- Strategies this tool will not use. never = true is permanent policy; the rest are auto-pauses the owner can clear.
create table if not exists evals_strategy_pause (
  strategy_key text primary key, reason text not null, never boolean not null default false,
  paused_at timestamptz not null default now(), cleared_at timestamptz, cleared_n integer
);
insert into evals_strategy_pause (strategy_key, reason, never) values
  ('rf1h_pump', '1H pump-fade: off until it proves out (scope 6)', true),
  ('fib_75', 'flagged pause + review (scope 6)', true),
  ('limit_sweep', 'retired strategy (scope 6)', true),
  ('my_plans', 'his own manual plans, not a tested strategy', true)
on conflict do nothing;

alter table evals_people enable row level security;
alter table evals_accounts enable row level security;
alter table evals_cards enable row level security;
alter table evals_proofs enable row level security;
alter table evals_payouts enable row level security;
alter table evals_strategy_pause enable row level security;

-- Family access opens only after 10K-2 is funded AND a payout from it has landed. Read from the desk's own records, no switch.
create or replace function public.evals_gate() returns jsonb
 language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'passed', exists (select 1 from prop_accounts where account_id = 'BRK-PRO-10K-2' and funded_at is not null),
    'paid', exists (select 1 from prop_payouts where account_id = 'BRK-PRO-10K-2' and paid_at is not null),
    'open', exists (select 1 from prop_accounts where account_id = 'BRK-PRO-10K-2' and funded_at is not null)
            and exists (select 1 from prop_payouts where account_id = 'BRK-PRO-10K-2' and paid_at is not null)) $$;

-- Auto-pause: 10+ live trades with a negative average. Sticky until the owner clears it; after that it takes 10 more trades to re-pause.
create or replace function public.evals_pause_refresh() returns void
 language sql security definer set search_path to 'public' as $$
  insert into evals_strategy_pause (strategy_key, reason)
  select x.strategy_key, format('auto-pause: %s live trades, average %sR', x.n, round(x.a, 2))
    from (select q.strategy_key, count(q.r_net) n, avg(q.r_net) a from prop_signals q
           where not q.is_backtest and q.r_net is not null group by 1) x
   where x.n >= 10 and x.a < 0
  on conflict (strategy_key) do update set reason = excluded.reason, paused_at = now(), cleared_at = null, cleared_n = null
   where not evals_strategy_pause.never and evals_strategy_pause.cleared_at is not null
     and (select count(q.r_net) from prop_signals q where q.strategy_key = evals_strategy_pause.strategy_key and not q.is_backtest and q.r_net is not null)
         >= evals_strategy_pause.cleared_n + 10 $$;

-- Setups the tool may offer right now, best expected value first. Read-only. Same tests as the desk (eligible, A+ filters,
-- +0.10R expected, within 3% of price) and stricter: the strategy needs a passing 30+ trade record in today's market,
-- must not be paused here, the price feed must be fresh, and nobody using Moonbag may be working the opposite side.
create or replace function public.evals_candidates() returns jsonb
 language sql stable security definer set search_path to 'public' as $$
  with s as (
    select p.signal_id, p.strategy_key, p.coin, p.side, p.entry, p.stop, p.valid_until, px.c price,
           (mb_setup_ev(p.signal_id)->>'ev')::numeric ev, mb_regime_edge(p.strategy_key, p.side) re, g.rt_n, g.rt_avg_r, g.rt_verdict,
           p.entry + case when p.side = 'long' then 1 else -1 end * 2 * abs(p.entry - p.stop) tp
      from prop_signals p join prop_strategies g using (strategy_key)
      cross join lateral (select c.c, c.ts from candles c where c.asset = p.coin and c.tf = '15m' order by c.ts desc limit 1) px
     where not p.is_backtest and p.status = 'pending' and p.valid_until > now() + interval '10 minutes' and p.signal_at > now() - interval '5 days'
       and px.ts > now() - interval '45 minutes'
       and g.status = 'live' and mb_strategy_eligible(p.strategy_key, p.side)
       and not exists (select 1 from evals_strategy_pause z where z.strategy_key = p.strategy_key and (z.never or z.cleared_at is null))
       and abs(p.entry - px.c) / p.entry <= 0.03
       and (select (mb_aplus(p.strategy_key, p.coin, p.side)->>'aplus')::boolean))
  select coalesce(jsonb_agg(jsonb_build_object('signal_id', s.signal_id, 'strategy_key', s.strategy_key, 'coin', s.coin, 'side', s.side,
      'entry', s.entry, 'stop', s.stop, 'tp', s.tp, 'valid_until', s.valid_until, 'price', s.price, 'ev', s.ev,
      'test_n', case when s.rt_verdict = 'regime_only' then s.rt_n else (s.re->>'n')::int end,
      'test_r', case when s.rt_verdict = 'regime_only' then s.rt_avg_r else (s.re->>'avg_r')::numeric end,
      'live_n', l.n, 'live_r', l.a,
      'lev', coalesce((select c.max_leverage from prop_leverage_caps c where c.firm_key = 'breakout' and c.symbol = mb_base_symbol(s.coin)), 2)
    ) order by s.ev desc), '[]'::jsonb)
    from s cross join lateral (select count(q.r_net) n, round(avg(q.r_net), 2) a from prop_signals q
                                where q.strategy_key = s.strategy_key and not q.is_backtest and q.r_net is not null) l
   where s.re is not null and (s.re->>'n')::int >= 30 and s.ev >= 0.10
     and ((s.side = 'long' and s.price > s.entry and s.price < s.tp) or (s.side = 'short' and s.price < s.entry and s.price > s.tp))
     and not exists (select 1 from evals_cards k where k.coin = s.coin and k.side <> s.side and k.status in ('placed', 'filled'))
     and not exists (select 1 from prop_orders o where o.coin = s.coin and o.side <> s.side and o.status in ('active', 'filled')) $$;

-- Is each working order still valid? The desk sends the same reasons to Grok as CANCEL NOW.
create or replace function public.evals_watch(p_ids text[]) returns jsonb
 language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_object_agg(p.signal_id, jsonb_build_object('status', p.status, 'cancel', case
      when p.status in ('expired', 'ran_away', 'timeout') then 'the setup is over'
      when exists (select 1 from candles c where c.asset = p.coin and c.tf = '4h' and c.ts >= p.signal_at - interval '4 hours' and c.ts + interval '4 hours' <= now()
                    and ((p.side = 'short' and c.c > p.stop) or (p.side = 'long' and c.c < p.stop))) then 'price closed past the stop level'
      when mb_daily_trend(p.coin, now(), p.side) = 'against' then 'the daily trend turned against it' end)), '{}'::jsonb)
    from prop_signals p where p.signal_id = any(p_ids) $$;

revoke all on evals_people, evals_accounts, evals_cards, evals_proofs, evals_payouts, evals_strategy_pause from anon, authenticated;
revoke all on function evals_gate(), evals_pause_refresh(), evals_candidates(), evals_watch(text[]) from public, anon, authenticated;
grant execute on function evals_gate(), evals_pause_refresh(), evals_candidates(), evals_watch(text[]) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evals-proof', 'evals-proof', false, 1048576, array['image/jpeg', 'image/png', 'image/webp']) on conflict (id) do nothing;
