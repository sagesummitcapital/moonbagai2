-- Paid-access launch, phase 5: partner links and click logging. docs/PRODUCT_LAUNCH_SPEC.md §5, §8.
--
-- Stavros 2026-12-11: affiliate approvals are pending, so the links start as the plain main-site URLs
-- (is_affiliate = false, so the app does not label them as affiliate links). When a code is approved,
-- update the row's url and set is_affiliate = true: every page picks it up, nothing is hardcoded.
--   update affiliate_links set url = 'https://…?ref=…', is_affiliate = true, updated_at = now() where key = 'blofin';

create table if not exists public.affiliate_links (
  key          text primary key,
  url          text not null check (url ~ '^https://'),
  label        text not null,
  is_affiliate boolean not null default false,
  active       boolean not null default true,
  updated_at   timestamptz not null default now()
);

create table if not exists public.affiliate_clicks (
  id        bigint generated always as identity primary key,
  key       text not null,
  member_id text,
  placement text,
  at        timestamptz not null default now()
);
create index if not exists affiliate_clicks_key_at on public.affiliate_clicks (key, at desc);

alter table public.affiliate_links enable row level security;
alter table public.affiliate_clicks enable row level security;
revoke all on public.affiliate_links, public.affiliate_clicks from anon, authenticated;
drop policy if exists service_role_all on public.affiliate_links;
drop policy if exists service_role_all on public.affiliate_clicks;
create policy service_role_all on public.affiliate_links for all to service_role using (true) with check (true);
create policy service_role_all on public.affiliate_clicks for all to service_role using (true) with check (true);

insert into public.affiliate_links (key, url, label) values
  ('breakout',    'https://www.breakoutprop.com/', 'Breakout (crypto prop firm)'),
  ('blofin',      'https://blofin.com/',           'BloFin (crypto exchange)'),
  ('tradingview', 'https://www.tradingview.com/',  'TradingView (charts)')
on conflict (key) do nothing;
