-- Pricing change (Stavros, 2026-12-13): only the first 100 sign-ups get the 30-day free BTC tier.
-- free_trial = false marks a member who signed up after the free spots ran out (free_until = sign-up time).
-- Applied live via Supabase MCP on 2026-12-13.
alter table public.members add column if not exists free_trial boolean not null default true;
comment on column public.members.free_trial is 'True if this member got the 30-day free BTC window (first 100 sign-ups, counted in Clerk). False = signed up after the free spots ran out.';
