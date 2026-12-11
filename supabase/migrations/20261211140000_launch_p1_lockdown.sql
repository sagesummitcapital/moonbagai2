-- Paid-access launch, phase 1a: lock the database down before any member touches it.
-- docs/PRODUCT_LAUNCH_SPEC.md §4 "Security" and §12 phase 1.
--
-- The app only ever talks to Supabase with the service-role key (lib/supabase/admin.ts), and every
-- pg_cron job runs as postgres, so none of this changes what the desk or the agent API can do.
-- What it closes: anyone holding the project's public (anon) key could read six tables with
-- row-level security off, read ~85 views (views bypass RLS, e.g. v_balance_sheet, v_daily_pnl,
-- v_open_positions) and execute ~195 functions, 60 of them SECURITY DEFINER.

-- 1. Row-level security on the six tables that had it off. Service role only.
do $$
declare t text;
begin
  foreach t in array array['lev_universe', 'rotation_scans', 'strategy_doc', 'agents', 'agent_runs', 'x_posts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists service_role_all on public.%I', t);
    execute format('create policy service_role_all on public.%I for all to service_role using (true) with check (true)', t);
  end loop;
end $$;

-- 2. Views run with their owner's rights, so RLS on the tables underneath does not protect them.
--    Take every public view away from anon and authenticated.
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('v', 'm') loop
    execute format('revoke all on public.%I from anon, authenticated', r.relname);
  end loop;
end $$;

-- 3. Tables: belt and braces (RLS already blocks them, the grant should not be there either).
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') loop
    execute format('revoke all on public.%I from anon, authenticated', r.relname);
  end loop;
end $$;
revoke all on all sequences in schema public from anon, authenticated;

-- 4. Functions: service role keeps execute explicitly, everyone else loses it.
grant execute on all functions in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;

-- 5. Future objects made by postgres in public are not handed to anon/authenticated automatically.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public grant execute on functions to service_role;
