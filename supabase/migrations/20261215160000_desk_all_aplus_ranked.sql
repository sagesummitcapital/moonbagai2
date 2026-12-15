-- Stavros 12/15: "send me all a+ setups, but give them a rating and a way to rank them, then if better ones come in,
-- i want to know, i think the 3 trade limit is causing poor results".
-- Order desk section B rewritten:
--   * every A+ setup is sent. Within his limits (3 working orders, his day plan) it is a PLACE LIMIT as before.
--     Beyond them (A+ LOCKED by his day plan, or 3 orders already working) it is an "A+ SETUP (OVER YOUR LIMIT)" note:
--     same levels and size, the reason it is over, and his call. Stored as prop_orders status 'offered'.
--   * every note carries RATING n/100 (mb_setup_rating) and RANK k of m among the setups still in play.
--   * no more automatic swaps (CR-140/141): when a new setup outranks one of his resting orders, the note says so and he decides.
--   * an 'offered' setup he places anyway (Grok: PLACED/RESTING/FILL CONFIRMED <id>) becomes a tracked active order.
-- His limits themselves (3 at once, 3 a day, 2 losses, $240 day stop) are unchanged: those are his call.
do $$
declare v_def text; v_new text; v_a int; v_b int;
begin
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);

  -- declare the new variables
  v_new := replace(v_def, 'v_score numeric; n_swap int := 0;', 'v_score numeric; n_swap int := 0; v_rt jsonb; v_over text; v_rank int; v_of int; v_beat text; n_offer int := 0;');
  if v_new = v_def then raise exception 'patch failed: declare'; end if;
  v_def := v_new;

  -- 'offered' → active when he places it
  v_new := replace(v_def, $o$  -- (CR-140) when he places it:$o$, $n$  -- (12/15) an A+ setup over his limit that he placed anyway: track it like any order
  update prop_orders po set status = 'active', placed_at = jj.created_at, reason = 'placed by Stavros from the A+ list (via Grok #' || jj.id || ')', updated_at = now()
    from desk_journal jj
   where po.status = 'offered' and jj.author <> 'claude' and jj.created_at > po.created_at
     and jj.body ~* ('(PLACED|RESTING|FILL(ED)? CONFIRMED)[^\n]{0,80}' || po.signal_id);
  -- (CR-140) when he places it:$n$);
  if v_new = v_def then raise exception 'patch failed: offered'; end if;
  v_def := v_new;

  v_a := strpos(v_def, '  -- B) NEW A+ SETUPS');
  v_b := strpos(v_def, '  return jsonb_build_object(''swapped''');
  if v_a = 0 or v_b = 0 then raise exception 'patch failed: section B not found'; end if;
  v_new := left(v_def, v_a - 1) || $blk$  -- B) EVERY A+ SETUP (12/15): within his limits → PLACE LIMIT; over them → A+ SETUP (OVER YOUR LIMIT), his call. Rated and ranked.
  select count(*) into v_active from prop_orders where status in ('active','filled');
  for s in select p.*, g.bt_avg_r from prop_signals p join prop_strategies g using (strategy_key)
            where not p.is_backtest and p.status = 'pending' and g.status = 'live' and mb_gate_side_ok(p.strategy_key, p.side) and p.valid_until > now() + interval '30 minutes'
              and p.signal_at > now() - interval '5 days'
              and not exists (select 1 from prop_orders q where q.signal_id = p.signal_id)
              and not exists (select 1 from prop_orders q where q.coin = p.coin and q.side = p.side and (q.status in ('active','filled','offered') or (q.created_at > now() - interval '24 hours' and abs(q.entry - p.entry) / p.entry < 0.015)))
            order by g.bt_avg_r desc, p.signal_at desc loop
    v_tp := s.entry + case when s.side = 'long' then 1 else -1 end * 2 * abs(s.entry - s.stop);
    -- price must not already be past the target or through the entry
    select c.c into v_px from candles c where c.asset = s.coin and c.tf = '15m' order by c.ts desc limit 1;
    continue when v_px.c is null or (s.side = 'short' and (v_px.c >= s.entry or v_px.c <= v_tp)) or (s.side = 'long' and (v_px.c <= s.entry or v_px.c >= v_tp));
    select x into z from jsonb_array_elements(mb_ps_sizing(s.coin, s.entry, s.stop, s.strategy_key, s.side)) x where x->>'account' = v_acct and x->>'status' in ('A+ PROP', 'A+ LOCKED');
    continue when z is null;
    v_over := null;
    if z->>'status' = 'A+ LOCKED' then
      v_over := (select string_agg(value, '; ') from jsonb_array_elements_text(z->'locks'));
      z := z || coalesce(mb_prop_pass_size(v_acct, s.coin, s.entry, s.stop, v_tp), '{}'::jsonb);
    elsif v_active >= 3 then
      v_over := format('%s orders already working (your limit is 3 at once)', v_active);
    end if;
    continue when z->>'qty' is null;
    v_risk := (z->>'risk')::numeric; v_qty := (z->>'qty')::numeric;
    v_rt := mb_setup_rating(s.signal_id);
    -- rank among everything still in play: his working orders + A+ setups offered and still valid
    with inplay as (
      select o.signal_id, (mb_setup_rating(o.signal_id)->>'rating')::int rt, o.status, o.coin, o.side, o.entry from prop_orders o join prop_signals p using (signal_id)
       where o.status in ('active', 'filled') or (o.status = 'offered' and p.status = 'pending' and p.valid_until > now()))
    select 1 + count(*) filter (where rt > (v_rt->>'rating')::int), count(*) + 1,
           (select format('%s %s %s (rating %s)', i.signal_id, i.coin, upper(i.side), i.rt) from inplay i
             where i.status = 'active' and i.rt < (v_rt->>'rating')::int order by i.rt asc limit 1)
      into v_rank, v_of, v_beat from inplay;
    if v_over is null then
      insert into desk_journal (author, recorded_by, kind, coin, body) values ('claude','claude','note', s.coin,
        format('FOR GROK — PLACE LIMIT %s · %s %s · LIMIT %s · STOP %s · TARGET %s (2R, hold it) · size %s %s ($%s risk%s) on %s · price now %s (%s%% away) · valid until %s Phoenix · %s (tested %sR avg) · RATING %s/100, rank %s of %s in play (edge %s/60, %s independent %s %s/20, distance %s/20)%s. Tell Stavros now to place this resting limit. You will get FILLED, CANCEL NOW or RESULT for it.',
          s.signal_id, s.coin, upper(s.side), mb_px(s.entry), mb_px(s.stop), mb_px(v_tp), trim(to_char(v_qty, 'FM999999990.0000')), s.coin, v_risk,
          case when v_red then ', half size: red-folder day' else '' end, v_acct, mb_px(v_px.c), round(abs(s.entry - v_px.c) / s.entry * 100, 2), to_char(s.valid_until at time zone 'America/Phoenix', 'Dy HH12:MI AM'), s.strategy_key, s.bt_avg_r,
          v_rt->>'rating', v_rank, v_of, v_rt->>'edge_pts', v_rt->>'agree', case when (v_rt->>'agree')::int = 1 then 'family' else 'families' end, v_rt->>'agree_pts', v_rt->>'dist_pts',
          case when v_beat is not null then format(' · BETTER than his resting %s', v_beat) else '' end))
      returning id into v_note;
      insert into prop_orders (signal_id, account_id, coin, side, entry, stop, tp, qty, risk, strategy_key, placed_note) values (s.signal_id, v_acct, s.coin, s.side, s.entry, s.stop, v_tp, v_qty, v_risk, s.strategy_key, v_note);
      v_active := v_active + 1; n_place := n_place + 1;
    else
      insert into desk_journal (author, recorded_by, kind, coin, body) values ('claude','claude','note', s.coin,
        format('FOR GROK — A+ SETUP (OVER YOUR LIMIT) %s · %s %s · LIMIT %s · STOP %s · TARGET %s (2R) · size %s %s ($%s risk) on %s · price now %s (%s%% away) · valid until %s Phoenix · %s · RATING %s/100, rank %s of %s in play (edge %s/60, %s independent %s %s/20, distance %s/20). Over your limit because: %s.%s His call: tell Stavros it is there; if he places it anyway, reply "PLACED %s" and the desk tracks it.',
          s.signal_id, s.coin, upper(s.side), mb_px(s.entry), mb_px(s.stop), mb_px(v_tp), trim(to_char(v_qty, 'FM999999990.0000')), s.coin, v_risk, v_acct,
          mb_px(v_px.c), round(abs(s.entry - v_px.c) / s.entry * 100, 2), to_char(s.valid_until at time zone 'America/Phoenix', 'Dy HH12:MI AM'), s.strategy_key,
          v_rt->>'rating', v_rank, v_of, v_rt->>'edge_pts', v_rt->>'agree', case when (v_rt->>'agree')::int = 1 then 'family' else 'families' end, v_rt->>'agree_pts', v_rt->>'dist_pts', v_over,
          case when v_beat is not null then format(' BETTER than his resting %s: if he only wants one, cancel that and place this.', v_beat) else '' end, s.signal_id))
      returning id into v_note;
      insert into prop_orders (signal_id, account_id, coin, side, entry, stop, tp, qty, risk, strategy_key, placed_note, status, reason)
        values (s.signal_id, v_acct, s.coin, s.side, s.entry, s.stop, v_tp, v_qty, v_risk, s.strategy_key, v_note, 'offered', v_over);
      n_offer := n_offer + 1;
    end if;
  end loop;
$blk$ || replace(substr(v_def, v_b), $o$'swapped', n_swap,$o$, $n$'offered', n_offer, 'swapped', n_swap,$n$);
  execute v_new;
end $$;
