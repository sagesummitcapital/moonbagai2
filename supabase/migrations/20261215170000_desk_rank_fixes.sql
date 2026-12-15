-- 12/15 follow-ups to 20261215160000_desk_all_aplus_ranked.sql (applied as desk_rank_alias_fix + desk_rank_by_rating_record_line).
-- (1) The rank query used aliases o/p, which clash with the desk's own record variable o: "column reference o.signal_id is ambiguous".
--     Caught in a rolled-back dry run before any live A+ setup hit it.
-- (2) #1747 (Stavros via Grok): judge by trade count, average R AND cumulative R together. The rating's edge part already scales
--     the average by sample size (30-trade prior toward the tested average); now the desk also picks which setups get his slots by
--     RATING (was: tested average only) and prints "live record: N trades · avg xR · cumulative yR" on every PLACE LIMIT / A+ SETUP note.
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def,
    $o$select o.signal_id, (mb_setup_rating(o.signal_id)->>'rating')::int rt, o.status, o.coin, o.side, o.entry from prop_orders o join prop_signals p using (signal_id)
       where o.status in ('active', 'filled') or (o.status = 'offered' and p.status = 'pending' and p.valid_until > now()))$o$,
    $n$select po2.signal_id, (mb_setup_rating(po2.signal_id)->>'rating')::int rt, po2.status, po2.coin, po2.side, po2.entry from prop_orders po2 join prop_signals ps2 on ps2.signal_id = po2.signal_id
       where po2.status in ('active', 'filled') or (po2.status = 'offered' and ps2.status = 'pending' and ps2.valid_until > now()))$n$);
  if v_new = v_def then raise exception 'patch failed: rank alias'; end if;
  execute v_new;

  v_def := pg_get_functiondef('public.mb_setup_rating(text)'::regprocedure);
  v_new := replace(v_def, $o$f as (select count(q.r_net) n, avg(q.r_net) m from$o$, $n$f as (select count(q.r_net) n, avg(q.r_net) m, coalesce(sum(q.r_net), 0) t from$n$);
  v_new := replace(v_new, $o$e as (select (f.n * coalesce(f.m, 0) + 30 * coalesce(s.bt_avg_r, 0)) / (f.n + 30) edge, f.n, f.m from f, s)$o$,
                          $n$e as (select (f.n * coalesce(f.m, 0) + 30 * coalesce(s.bt_avg_r, 0)) / (f.n + 30) edge, f.n, f.m, f.t from f, s)$n$);
  v_new := replace(v_new, $o$'live_avg', round(e.m, 3),$o$, $n$'live_avg', round(e.m, 3), 'live_sum', round(e.t, 2),$n$);
  if v_new = v_def or v_new not like '%live_sum%' then raise exception 'patch failed: rating sum'; end if;
  execute v_new;

  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$            order by g.bt_avg_r desc, p.signal_at desc loop
    v_tp := s.entry$o$, $n$            order by (mb_setup_rating(p.signal_id)->>'rating')::int desc nulls last, g.bt_avg_r desc, p.signal_at desc loop
    v_tp := s.entry$n$);
  v_new := replace(v_new, $o$%s (tested %sR avg) · RATING$o$, $n$%s (tested %sR avg; live record: %s trades · avg %sR · cumulative %sR) · RATING$n$);
  v_new := replace(v_new, $o$s.strategy_key, s.bt_avg_r,
          v_rt->>'rating'$o$, $n$s.strategy_key, s.bt_avg_r, v_rt->>'live_n', coalesce(v_rt->>'live_avg', '0'), v_rt->>'live_sum',
          v_rt->>'rating'$n$);
  v_new := replace(v_new, $o$Phoenix · %s · RATING$o$, $n$Phoenix · %s (live record: %s trades · avg %sR · cumulative %sR) · RATING$n$);
  v_new := replace(v_new, $o$'Dy HH12:MI AM'), s.strategy_key,
          v_rt->>'rating'$o$, $n$'Dy HH12:MI AM'), s.strategy_key, v_rt->>'live_n', coalesce(v_rt->>'live_avg', '0'), v_rt->>'live_sum',
          v_rt->>'rating'$n$);
  if (length(v_new) - length(replace(v_new, 'live record:', ''))) / 12 <> 2 or v_new not like '%order by (mb_setup_rating(p.signal_id)%' then raise exception 'patch failed: desk record line'; end if;
  execute v_new;
end $$;
