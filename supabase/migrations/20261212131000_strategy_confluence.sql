-- 2026-12-12 Stavros: "add something visually that tells me they are overlapping strats calling for same trade ...
-- I'll decide position sizing, just call out the trades themselves."
--
-- The engine already sends one trade per coin and direction (CR-121: the best-tested strategy sends it, the rest are
-- graded but not sent), so R is counted once on every member page. What was missing is saying which other live
-- strategies called the same trade. This adds:
--   prop_signals.flagged_by     live strategies calling the sent trade (its own first), kept current while it is open
--   mb_ps_flagged(id)           who agrees: the sent trade's own strategy plus live, non-lab strategies (not "Your plans") with a signal on the same coin and
--                               direction from 20 hours before the sent trade until it closes (max 20 hours after)
--   mb_ps_flagged_line(id)      ' · CALLED BY 3 STRATEGIES: ...' for desk notes, '' when only one strategy calls it
--   mb_ps_confluence()          run by mb_ps_run after sending; updates flagged_by and tells the desk when another
--                               strategy joins a trade that is still open (same entry/stop/target, nothing new to place)
--   pub_flagged_by(id)          public strategy names for member pages (null unless 2+ strategies agree)
-- No sizing, grading, sending or status logic changes.

alter table public.prop_signals add column if not exists flagged_by text[];

create or replace function public.mb_ps_flagged(p_id text)
returns text[] language sql stable set search_path = public as $$
  select array_agg(x.k order by (x.k = p.strategy_key) desc, x.first_at, x.k)
    from prop_signals p
    cross join lateral (
      select o.strategy_key k, min(o.signal_at) first_at
        from prop_signals o
        join prop_strategies g on g.strategy_key = o.strategy_key
         and (o.strategy_key = p.strategy_key or (g.status = 'live' and not g.lab_only and g.strategy_key <> 'my_plans'))
       where o.coin = p.coin and o.side = p.side and not o.is_backtest
         and o.signal_at between p.signal_at - interval '20 hours' and least(p.signal_at + interval '20 hours', coalesce(p.exit_at, 'infinity'::timestamptz))
       group by 1) x
   where p.signal_id = p_id
   group by p.strategy_key
$$;

create or replace function public.mb_ps_flagged_line(p_id text)
returns text language plpgsql stable set search_path = public as $$
declare v text[] := mb_ps_flagged(p_id); names text;
begin
  if coalesce(array_length(v, 1), 0) < 2 then return ''; end if;
  select string_agg(coalesce(sp.public_name, g.name), ' + ' order by array_position(v, g.strategy_key)) into names
    from prop_strategies g left join strategy_public sp on sp.strategy_key = g.strategy_key where g.strategy_key = any(v);
  return format(' · CALLED BY %s STRATEGIES: %s (one trade, counted once)', array_length(v, 1), names);
end $$;

create or replace function public.mb_ps_confluence()
returns int language plpgsql set search_path = public as $$
declare s record; v text[]; n int := 0; names text;
begin
  for s in select p.signal_id, p.coin, p.side, p.status, p.flagged_by, p.entry, p.stop, p.tp from prop_signals p
            where p.pushed and not p.is_backtest and p.strategy_key <> 'my_plans' and p.signal_at > now() - interval '2 days' loop
    v := mb_ps_flagged(s.signal_id);
    continue when v is not distinct from s.flagged_by;
    update prop_signals set flagged_by = v where signal_id = s.signal_id;
    n := n + 1;
    -- a strategy joined after the trade was sent (the send note already listed the ones there at send time)
    if s.flagged_by is not null and coalesce(array_length(v, 1), 0) > coalesce(array_length(s.flagged_by, 1), 0) and s.status in ('pending', 'filled') then
      select string_agg(coalesce(sp.public_name, g.name), ' + ' order by array_position(v, g.strategy_key)) into names
    from prop_strategies g left join strategy_public sp on sp.strategy_key = g.strategy_key where g.strategy_key = any(v);
      insert into desk_journal (author, recorded_by, kind, coin, body) values ('claude', 'claude', 'note', s.coin,
        format('FOR GROK — SAME TRADE, MORE STRATEGIES %s · %s %s is now called by %s strategies: %s. Same entry %s, stop %s, target %s. Nothing new to place: tell him this trade now has more strategies behind it.',
          s.signal_id, s.coin, upper(s.side), array_length(v, 1), names, s.entry, s.stop, s.tp));
    end if;
  end loop;
  return n;
end $$;

create or replace function public.pub_flagged_by(p_id text)
returns text[] language sql stable set search_path = public as $$
  select case when coalesce(array_length(p.flagged_by, 1), 0) >= 2 then
           (select array_agg(coalesce(sp.public_name, pub_clean(g.name)) order by array_position(p.flagged_by, g.strategy_key))
              from prop_strategies g left join strategy_public sp on sp.strategy_key = g.strategy_key
             where g.strategy_key = any(p.flagged_by)) end
    from prop_signals p where p.signal_id = p_id
$$;

revoke all on function public.mb_ps_flagged(text) from public, anon, authenticated;
revoke all on function public.mb_ps_flagged_line(text) from public, anon, authenticated;
revoke all on function public.mb_ps_confluence() from public, anon, authenticated;
revoke all on function public.pub_flagged_by(text) from public, anon, authenticated;

-- Backfill sent trades (no desk notes for the past).
update public.prop_signals set flagged_by = mb_ps_flagged(signal_id) where pushed and not is_backtest and strategy_key <> 'my_plans';

-- Wire it in (same in-place patch style as 20261211224000_strategy_cleanup.sql).
do $do$
declare d text; o text;
begin
  -- mb_ps_run: list agreeing strategies on the send note, then keep the lists current after sending
  d := pg_get_functiondef('public.mb_ps_run()'::regprocedure); o := d;
  d := replace(d, $a$'FOR GROK — PROP TRADE %s · %s %s — %s. Limit$a$, $a$'FOR GROK — PROP TRADE %s · %s %s — %s%s. Limit$a$);
  d := replace(d, $a$s.signal_id, s.coin, upper(s.side), s.sname, s.entry$a$, $a$s.signal_id, s.coin, upper(s.side), s.sname, mb_ps_flagged_line(s.signal_id), s.entry$a$);
  d := replace(d, $a$  -- 3b. morning watch list$a$, $a$  perform mb_ps_confluence();  -- 2026-12-12: who else calls each sent trade
  -- 3b. morning watch list$a$);
  if d = o or position('mb_ps_flagged_line(s.signal_id), s.entry' in d) = 0 or position('perform mb_ps_confluence()' in d) = 0
     or position('%s%s. Limit' in d) = 0 then
    raise exception 'mb_ps_run confluence patch did not apply';
  end if;
  execute d;

  -- mb_send_to_stavros (A+ note): same line
  d := pg_get_functiondef('public.mb_send_to_stavros(text)'::regprocedure); o := d;
  d := replace(d, $a$· strategy: %s (%s tested trades, %sR avg).$a$, $a$· strategy: %s (%s tested trades, %sR avg)%s.$a$);
  d := replace(d, $a$s.sname, s.bt_n, s.bt_avg_r, s.signal_id))$a$, $a$s.sname, s.bt_n, s.bt_avg_r, mb_ps_flagged_line(s.signal_id), s.signal_id))$a$);
  if d = o or position('mb_ps_flagged_line(s.signal_id), s.signal_id' in d) = 0 or position('%sR avg)%s.' in d) = 0 then
    raise exception 'mb_send_to_stavros confluence patch did not apply';
  end if;
  execute d;

  -- pub_setups (also feeds pub_today): flagged_by on every setup
  d := pg_get_functiondef('public.pub_setups(text)'::regprocedure); o := d;
  d := replace(d, $a$'filled_at', s.filled_at, 'resolved_at', s.resolved_at) js$a$,
                  $a$'filled_at', s.filled_at, 'resolved_at', s.resolved_at, 'flagged_by', pub_flagged_by(s.id)) js$a$);
  if d = o then raise exception 'pub_setups flagged_by patch did not apply'; end if;
  execute d;
end $do$;
