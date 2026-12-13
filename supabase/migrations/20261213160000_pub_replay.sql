-- Homepage setup replay (website review 2026-12-13, release 2).
--
-- pub_replay() returns the latest finished crypto setup for each outcome (hit target, hit stop, never filled),
-- with the hourly candles around it and the levels that were marked when it was published. Every field is a
-- public number already shown on the scorecard (symbol, side, entry, stop, target, outcome, times). The strategy
-- comes back as its internal name and is swapped for the public name in lib/member/mask.ts before rendering.
-- Default = whichever of the three finished most recently, so the page never cherry-picks a winner.

create or replace function public.pub_replay()
returns jsonb
language sql
stable
set search_path to 'public'
as $$
  with rows as (
    select r.*,
           case when r.status in ('missed', 'expired') then 'unfilled' else r.status end as kind,
           greatest(coalesce(r.resolved_at, r.created_at), r.created_at) as end_at
      from pub_setup_rows(now()) r
     where r.grp = 'Crypto'
       and r.status in ('target', 'stop', 'missed', 'expired')
       and r.resolved_at > now() - interval '45 days'
       and r.stop is not null and r.tp1 is not null
       and exists (select 1 from candles c where c.asset = r.symbol and c.tf = '1h' and c.ts <= r.created_at - interval '24 hours')
  ),
  pick as (
    select distinct on (kind) * from rows order by kind, resolved_at desc, created_at desc
  ),
  ex as (
    select p.*,
           case when p.end_at - p.created_at > interval '5 days' then '4h' else '1h' end as tf
      from pick p
  )
  select jsonb_build_object(
    'as_of', now(),
    'default', (select kind from ex order by resolved_at desc, created_at desc limit 1),
    'examples', coalesce((
      select jsonb_object_agg(ex.kind, jsonb_build_object(
        'id', ex.id, 'stream', ex.stream, 'symbol', ex.symbol, 'direction', ex.direction, 'grade', ex.grade,
        'strategy', ex.strategy, 'entry', ex.entry, 'stop', ex.stop, 'tp1', ex.tp1, 'plan_r', ex.plan_r,
        'status', ex.status, 'outcome_r', ex.outcome_r,
        'created_at', ex.created_at, 'expires_at', ex.expires_at, 'filled_at', ex.filled_at, 'resolved_at', ex.resolved_at,
        'tf', ex.tf,
        -- Levels as they stood at publication time (nearest two above and below price).
        'levels', (
          select coalesce(jsonb_agg(distinct jsonb_build_object('label', l->>'label', 'px', (l->>'px')::numeric)), '[]'::jsonb)
            from (select pub_asset_levels(ex.symbol, ex.created_at, false) as a) z,
                 lateral (select e from jsonb_array_elements(coalesce(z.a->'above', '[]'::jsonb)) with ordinality t(e, i) where i <= 2
                          union all
                          select e from jsonb_array_elements(coalesce(z.a->'below', '[]'::jsonb)) with ordinality t(e, i) where i <= 2) q(l)
        ),
        'candles', (
          select coalesce(jsonb_agg(jsonb_build_array(extract(epoch from c.ts)::bigint, c.o, c.h, c.l, c.c) order by c.ts), '[]'::jsonb)
            from candles c
           where c.asset = ex.symbol and c.tf = ex.tf
             and c.ts >= ex.created_at - case when ex.tf = '4h' then interval '6 days' else interval '24 hours' end
             and c.ts <= least(now(), ex.end_at + case when ex.tf = '4h' then interval '2 days' else interval '12 hours' end)
        )
      ))
      from ex
    ), '{}'::jsonb)
  );
$$;

revoke all on function public.pub_replay() from public, anon, authenticated;
