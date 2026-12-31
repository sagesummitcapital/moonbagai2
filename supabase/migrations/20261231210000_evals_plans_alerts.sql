-- Prop-eval tool: every Breakout plan and size, plus each person's own AI connection and trade alerts (Stavros 2026-12-31).
-- Additive: two wider checks on evals_accounts, one more channel in the member rate limiter, three new tables, one cron job.
-- The desk's own alerts (mb_grok_doorbell, grok_webhook_config) and member webhooks are not touched.
-- Undo: select cron.unschedule('evals_tick'); drop function evals_tick(); drop table evals_alerts, evals_connections, evals_tick_secret;

alter table evals_accounts drop constraint if exists evals_accounts_plan_check, drop constraint if exists evals_accounts_size_check;
alter table evals_accounts
  add constraint evals_accounts_plan_check check (plan in ('classic', 'pro', 'turbo')),
  add constraint evals_accounts_size_check check (size in (5000, 10000, 25000, 50000, 100000) or (size = 200000 and plan in ('pro', 'turbo')));

-- 'evals' = screenshot readings, counted apart from Ask Moonbag questions.
alter table member_agent_usage drop constraint if exists member_agent_usage_channel_check;
alter table member_agent_usage add constraint member_agent_usage_channel_check check (channel in ('ask', 'api', 'mcp', 'evals'));

-- One AI connection per person. The private link's key is stored as a SHA-256 hash and reaches only that person's account.
create table if not exists evals_connections (
  member_id text primary key,
  key_hash text unique,
  hook_url text, hook_key text,               -- where alerts are posted, and the Bearer key their AI app asks for (optional)
  created_at timestamptz not null default now(),
  last_used_at timestamptz, last_sent_at timestamptz, last_error text
);

-- Every alert once per account. Also what their AI reads through the private link.
create table if not exists evals_alerts (
  id bigint generated always as identity primary key,
  account_id bigint not null references evals_accounts(id),
  key text not null, kind text not null, text text not null, trade jsonb,
  created_at timestamptz not null default now(),
  attempts integer not null default 0, delivered_at timestamptz,
  unique (account_id, key)
);
create index if not exists evals_alerts_acct on evals_alerts (account_id, created_at desc);

-- The database's own password for calling the site's alert route. Made here, never leaves the database and the server.
create table if not exists evals_tick_secret (one boolean primary key default true check (one), secret text not null);
insert into evals_tick_secret (secret) values (encode(extensions.gen_random_bytes(32), 'hex')) on conflict do nothing;

alter table evals_connections enable row level security;
alter table evals_alerts enable row level security;
alter table evals_tick_secret enable row level security;
revoke all on evals_connections, evals_alerts, evals_tick_secret from anon, authenticated;

-- Every 5 minutes, only while someone with a running account is connected: ask the site to work out and send new alerts.
create or replace function public.evals_tick() returns void
 language sql security definer set search_path to 'public' as $$
  select net.http_post(url := 'https://www.moonbag.ai/api/evals/tick', body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || s.secret), timeout_milliseconds := 30000)
    from evals_tick_secret s
   where exists (select 1 from evals_connections c join evals_accounts a using (member_id) where a.stage in ('evaluation', 'funded')) $$;
revoke all on function evals_tick() from public, anon, authenticated;
grant execute on function evals_tick() to service_role;

select cron.schedule('evals_tick', '2-57/5 * * * *', $$select public.evals_tick()$$);
