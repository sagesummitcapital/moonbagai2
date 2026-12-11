-- Paid-access launch, phase 2: members and billing. docs/PRODUCT_LAUNCH_SPEC.md §5, phase 2.
-- Free tier as decided by Stavros on 2026-12-11: live BTC for 30 days after sign-up, other markets shown
-- only as "has a live setup right now"; after day 30 a free account keeps the public scorecard only.
-- The Stripe webhook is the only writer of plan, status and the subscription fields.

create table if not exists public.members (
  clerk_user_id          text primary key,
  email                  text,
  plan                   text not null default 'free' check (plan in ('free', 'pro')),
  status                 text not null default 'none',   -- none | active | trialing | past_due | canceled | unpaid | incomplete ...
  stripe_customer_id     text unique,
  stripe_subscription_id text unique,
  price_id               text,
  founding               boolean not null default false,
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  free_until             timestamptz not null default now() + interval '30 days',
  onboarded_at           timestamptz,
  venue_choice           text,
  account_size           numeric,
  risk_pct               numeric not null default 1,
  alert_email            boolean not null default false,
  referral_code          text unique default substr(md5(random()::text || clock_timestamp()::text), 1, 8),
  referred_by            text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create table if not exists public.stripe_events (
  id           text primary key,
  type         text not null,
  processed_at timestamptz not null default now()
);

alter table public.members enable row level security;
alter table public.stripe_events enable row level security;
revoke all on public.members, public.stripe_events from anon, authenticated;
drop policy if exists service_role_all on public.members;
create policy service_role_all on public.members for all to service_role using (true) with check (true);
drop policy if exists service_role_all on public.stripe_events;
create policy service_role_all on public.stripe_events for all to service_role using (true) with check (true);

-- Founding wave: 100 seats at $49 for life. A seat is held while the founding subscription is paying.
create or replace function public.member_founding_left() returns int
language sql stable set search_path = public as $$
  select greatest(0, 100 - (select count(*) from members where founding and plan = 'pro'))::int
$$;

-- free | pro | expired. getMember() in lib/member/member.ts mirrors this; this is the database copy for reports.
create or replace function public.member_tier(p_clerk_user_id text) returns text
language sql stable set search_path = public as $$
  select case when m.plan = 'pro' then 'pro' when now() < m.free_until then 'free' else 'expired' end
    from members m where m.clerk_user_id = p_clerk_user_id
$$;

revoke execute on function public.member_founding_left(), public.member_tier(text) from public, anon, authenticated;
grant execute on function public.member_founding_left(), public.member_tier(text) to service_role;
