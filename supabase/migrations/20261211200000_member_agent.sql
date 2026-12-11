-- Member agent + outside agents (2026-12-11).
--   member_api_keys      personal keys members paste into Grok, Claude, ChatGPT or their own scripts (hash only)
--   member_webhooks      one push URL per Pro member; Moonbag posts new live setups to it, signed
--   member_webhook_sent  which setups each webhook already received (no repeats)
--   member_agent_usage   one row per Ask Moonbag question or API/MCP call: rate limits + cost tracking
-- Locked down like every other table: no anon/authenticated access; the app uses the service-role key.

create table if not exists public.member_api_keys (
  id bigint generated always as identity primary key,
  member_id text not null references public.members(clerk_user_id) on delete cascade,
  name text not null default 'My agent',
  key_hash text not null unique,          -- sha256 hex of the full key; the key itself is shown once
  prefix text not null,                   -- first characters, so members can tell keys apart
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists member_api_keys_member on public.member_api_keys(member_id);

create table if not exists public.member_webhooks (
  member_id text primary key references public.members(clerk_user_id) on delete cascade,
  url text not null,
  secret text not null,                   -- signs each push (HMAC-SHA256); shown to the member once
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_sent_at timestamptz,
  sent_total int not null default 0,
  is_owner boolean not null default false  -- desk owners are Pro without a Stripe plan
);

create table if not exists public.member_webhook_sent (
  member_id text not null references public.members(clerk_user_id) on delete cascade,
  setup_id text not null,
  sent_at timestamptz not null default now(),
  request_id bigint,
  primary key (member_id, setup_id)
);

create table if not exists public.member_agent_usage (
  id bigint generated always as identity primary key,
  member_id text not null,
  channel text not null check (channel in ('ask', 'api', 'mcp')),
  created_at timestamptz not null default now(),
  tokens_in int,
  tokens_out int,
  cost_usd numeric(10, 5),
  ok boolean not null default true
);
create index if not exists member_agent_usage_recent on public.member_agent_usage(member_id, channel, created_at desc);

alter table public.member_api_keys enable row level security;
alter table public.member_webhooks enable row level security;
alter table public.member_webhook_sent enable row level security;
alter table public.member_agent_usage enable row level security;
revoke all on public.member_api_keys, public.member_webhooks, public.member_webhook_sent, public.member_agent_usage from anon, authenticated;

-- Rate limit: atomically checks the per-minute and per-day caps and, if under both, records the call.
-- Returns the new usage row id, or null when a cap is hit.
create or replace function public.member_agent_take(p_member text, p_channel text, p_per_min int, p_per_day int)
returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('member_agent:' || p_member || ':' || p_channel));
  if (select count(*) from member_agent_usage where member_id = p_member and channel = p_channel and created_at > now() - interval '1 minute') >= p_per_min
     or (select count(*) from member_agent_usage where member_id = p_member and channel = p_channel and ok and created_at > now() - interval '1 day') >= p_per_day then  -- failed calls don't use up the day
    return null;
  end if;
  insert into member_agent_usage(member_id, channel) values (p_member, p_channel) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.member_agent_take(text, text, int, int) from public, anon, authenticated;

-- Push: every 5 minutes, send each Pro member's webhook the live setups it has not received yet.
-- Only setups created after the webhook was added (no backlog flood), at most 5 per run, Pro members only.
-- Payload = the member-safe pub_setups('pro') rows (no sizing, accounts or journals).
create or replace function public.member_webhook_tick()
returns int
language plpgsql security definer set search_path = public, extensions as $$
declare w record; s jsonb; v_live jsonb; v_body text; v_ts text; v_sig text; v_req bigint; v_n int := 0;
begin
  v_live := coalesce(pub_setups('pro')->'live', '[]'::jsonb);
  if jsonb_array_length(v_live) = 0 then return 0; end if;
  for w in
    select h.* from member_webhooks h join members m on m.clerk_user_id = h.member_id
    where h.enabled and (m.plan = 'pro' or h.is_owner)
  loop
    for s in
      select x from jsonb_array_elements(v_live) x
      where (x->>'created_at')::timestamptz >= w.created_at - interval '10 minutes'
        and not exists (select 1 from member_webhook_sent t where t.member_id = w.member_id and t.setup_id = x->>'id')
      order by (x->>'created_at')::timestamptz
      limit 5
    loop
      -- Strategy names stay private: public name only (pub_strategy_public), never the internal one.
      s := jsonb_set(s, '{strategy}', to_jsonb(coalesce(nullif(pub_strategy_public(s->>'strategy')->>'name', ''), 'Moonbag strategy')));
      v_ts := extract(epoch from now())::bigint::text;
      v_body := jsonb_build_object('event', 'setup.live', 'sent_at', now(), 'setup', s,
        'note', 'Moonbag setup alert. Not financial advice. Read more: https://www.moonbag.ai/app/setups')::text;
      v_sig := encode(hmac(v_ts || '.' || v_body, w.secret, 'sha256'), 'hex');
      select net.http_post(
        url := w.url,
        body := v_body::jsonb,
        headers := jsonb_build_object('Content-Type', 'application/json',
          'Authorization', 'Bearer ' || w.secret,
          'X-Moonbag-Timestamp', v_ts,
          'X-Moonbag-Signature', 'sha256=' || v_sig),
        timeout_milliseconds := 5000) into v_req;
      insert into member_webhook_sent(member_id, setup_id, request_id) values (w.member_id, s->>'id', v_req) on conflict do nothing;
      update member_webhooks set last_sent_at = now(), sent_total = sent_total + 1 where member_id = w.member_id;
      v_n := v_n + 1;
    end loop;
  end loop;
  return v_n;
end $$;
revoke all on function public.member_webhook_tick() from public, anon, authenticated;

select cron.schedule('member_webhook_tick', '*/5 * * * *', $$select public.member_webhook_tick()$$);
