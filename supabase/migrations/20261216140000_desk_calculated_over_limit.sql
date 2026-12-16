-- 12/16 — Stavros (via Grok #1868): "I want to scrutinize this 'over limit', I want to be calculated. Not just a number of trades."
-- Overnight 12/15-16 the desk sent 11 OVER-LIMIT notes, all same-side alt ladder shorts, each "BETTER than LINK" (a rating count).
-- CR-166: over his limits a setup reaches him only as a calculated SWAP of his weakest RESTING order:
--   EV = P(fill) x shrunk edge (mb_setup_rating edge_r, CR-152), P(fill) from our own fill history by family and distance (prop_fill_curve).
--   Shown only if EV_new - EV_weakest >= +0.15R AND rating >= weakest + 15 (CR-162 margin), the same-side book does not grow past 2,
--   worst-case open risk after the swap fits his day room, and at most 1 per 4H close (best EV only). Otherwise it stays silent.
--   Filled trades are never swap targets. A setup held at his limits with nothing to swap is not sent.
-- Within his limits: PLACE LIMIT, best EV first plus a worst-case day-room check (all open + resting stop out).
-- CR-158 (Grok #1829): a feed touch of a placed limit says "LIMIT TOUCHED — CHECK YOUR FILL", not FILLED; "NOT FILLED / STILL RESTING <id>"
--   puts it back to resting and the touch is measured again from then on.
-- mb_px: small prices keep 4 significant digits (PEPE showed 0.0000).
-- No rule value changes ($60, 3 at once, 3 a day, 2 losses, $240).

create or replace function public.mb_px(x numeric) returns numeric language sql immutable as $$
  select case when x is null then null when abs(x) >= 1 then round(x, 2) when x = 0 then 0
              else round(x, greatest(4, 3 - floor(log(abs(x)))::int)) end $$;

create table if not exists public.prop_fill_curve (
  family text not null, bucket int not null, n int not null, filled int not null, p_fill numeric not null, refreshed_at timestamptz not null default now(),
  primary key (family, bucket));
alter table public.prop_fill_curve enable row level security;
revoke all on public.prop_fill_curve from anon, authenticated;

-- family: ladder (5-day limits) vs other (4-hour limits). bucket = whole % distance at alert time, 0..3 (3 = 3%+).
create or replace function public.mb_fill_family(p_key text) returns text language sql immutable as $$
  select case when p_key like 'ladder%' then 'ladder' else 'other' end $$;

create or replace function public.mb_fill_curve_refresh() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_rows int;
begin
  with s as (
    select mb_fill_family(p.strategy_key) fam, (p.filled_at is not null)::int f,
      abs(p.entry - (select c.c from candles c where c.asset = p.coin and c.tf = '15m' and c.ts <= p.created_at order by c.ts desc limit 1)) / p.entry * 100 d
    from prop_signals p
    where not p.is_backtest and p.status <> 'pending' and p.created_at > now() - interval '180 days'
      and exists (select 1 from prop_strategies g where g.strategy_key = p.strategy_key and g.strategy_key <> 'my_plans')),
  b as (select fam, least(3, floor(d))::int bucket, count(*) n, sum(f) filled from s where d is not null group by 1, 2),
  fam as (select fam, sum(filled)::numeric / nullif(sum(n), 0) avg_f from b group by 1)
  insert into prop_fill_curve (family, bucket, n, filled, p_fill, refreshed_at)
  select b.fam, b.bucket, b.n, b.filled, round((b.filled + 5 * fam.avg_f) / (b.n + 5), 3), now() from b join fam using (fam)
  on conflict (family, bucket) do update set n = excluded.n, filled = excluded.filled, p_fill = excluded.p_fill, refreshed_at = now();
  get diagnostics v_rows = row_count;
  return jsonb_build_object('rows', v_rows);
end $$;

-- EV of a setup or resting order at the current price: P(fill) x shrunk edge (net R per filled trade)
create or replace function public.mb_setup_ev(p_signal text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare s record; v_c numeric; v_d numeric; v_p numeric; v_rt jsonb;
begin
  select * into s from prop_signals where signal_id = p_signal;
  if s.signal_id is null then return null; end if;
  select c.c into v_c from candles c where c.asset = s.coin and c.tf = '15m' order by c.ts desc limit 1;
  v_d := abs(s.entry - v_c) / s.entry * 100;
  select p_fill into v_p from prop_fill_curve where family = mb_fill_family(s.strategy_key) and bucket = least(3, floor(coalesce(v_d, 3)))::int;
  v_rt := mb_setup_rating(p_signal);
  return jsonb_build_object('p_fill', coalesce(v_p, 0.5), 'edge_r', (v_rt->>'edge_r')::numeric, 'rating', (v_rt->>'rating')::int,
    'ev', round(coalesce(v_p, 0.5) * coalesce((v_rt->>'edge_r')::numeric, 0), 3), 'dist_pct', round(v_d, 2));
end $$;
revoke all on function public.mb_fill_curve_refresh(), public.mb_setup_ev(text) from public, anon, authenticated;

select public.mb_fill_curve_refresh();
select cron.schedule('mb_fill_curve_refresh', '35 0 * * *', 'select public.mb_fill_curve_refresh()');

-- last night's 11 over-limit offers were never taken; he is flat, so let them be judged again under the new rules
update public.prop_orders set status = 'lapsed', updated_at = now() where status = 'offered';

-- The whole desk as one plain create-or-replace (CR-153 direction: no more string patches for the desk).
create or replace function public.mb_limit_desk() returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare s record; o record; v_px record; z jsonb; v_red boolean; v_active int; v_note bigint; v_why text; v_tp numeric; v_risk numeric; v_qty numeric;
  n_place int := 0; n_cancel int := 0; n_fill int := 0; n_close int := 0; v_acct text; n_swap int := 0; v_rt jsonb; v_over text; v_rank int; v_of int; v_beat text; n_offer int := 0;
  v_plan jsonb; v_room numeric; v_open_risk numeric; v_ev jsonb; w record; v_side_n int; v_swap_done boolean := false; n_held int := 0;
begin
  select account_id into v_acct from prop_accounts where firm_key = 'breakout' and closed_at is null and stage in ('evaluation','funded') order by opened_at desc limit 1;
  if v_acct is null then return jsonb_build_object('note', 'no live prop account'); end if;
  v_plan := mb_prop_plan_state(v_acct);
  v_red := coalesce((v_plan->>'red_day')::boolean, false);
  -- his room today = the tighter of his own day stop and the firm daily limit
  v_room := least(coalesce((v_plan->>'room_to_day_stop')::numeric, 240), coalesce((v_plan->>'room_to_firm_daily')::numeric, 240));

  -- (CR-139) his own cancel / skip, told through Grok
  update prop_orders po set status = 'cancelled', reason = 'cancelled or skipped by Stavros (via Grok #' || jj.id || ')', updated_at = now()
    from desk_journal jj
   where (po.status = 'active' or (po.status = 'filled' and po.placed_at is null)) and jj.author <> 'claude' and jj.created_at > po.created_at
     and (jj.body ~* ('(ORDER CANCELLED|CANCELLED BY STAVROS|SKIPPED|NOT PLACED)[^\n]{0,40}' || po.signal_id)
          or jj.body ~* (po.signal_id || '[^\n]{0,80}\m(limit )?CANCELL?ED\M'));  -- also "<id> ... limit CANCELLED" (#1858)
  -- an over-limit setup / swap candidate he placed anyway: track it like any order
  update prop_orders po set status = 'active', placed_at = jj.created_at, reason = 'placed by Stavros from the A+ list (via Grok #' || jj.id || ')', updated_at = now()
    from desk_journal jj
   where po.status = 'offered' and jj.author <> 'claude' and jj.created_at > po.created_at
     and jj.body ~* ('(PLACED|RESTING|FILL(ED)? CONFIRMED)[^\n]{0,80}' || po.signal_id);
  -- CR-166: an over-limit offer / swap candidate he did not take within 4 hours lapses (it can be judged again on its own merits)
  update prop_orders po set status = 'lapsed', updated_at = now()
   where po.status = 'offered' and (po.created_at < now() - interval '4 hours'
         or not exists (select 1 from prop_signals ps where ps.signal_id = po.signal_id and ps.status = 'pending' and ps.valid_until > now()));
  -- (CR-140) when he places it
  update prop_orders po set placed_at = jj.created_at
    from desk_journal jj
   where po.placed_at is null and po.status in ('active','filled') and jj.author <> 'claude' and jj.created_at > po.created_at
     and jj.body ~* ('(PLACED|RESTING|FILL CONFIRMED)[^\n]{0,80}' || po.signal_id);
  -- (CR-158, #1829) our feed touched it but his venue did not fill: back to resting, touch measured again from now
  update prop_orders po set status = 'active', reason = 'still resting per Stavros (via Grok #' || jj.id || ')', updated_at = jj.created_at
    from desk_journal jj
   where po.status = 'filled' and coalesce(po.reason, '') not like 'fill reported by Stavros%' and jj.author <> 'claude' and jj.created_at > po.updated_at
     and jj.body ~* ('(NOT FILLED|STILL RESTING)[^\n]{0,60}' || po.signal_id);
  -- (CR-141) he kept / re-placed an order we had swapped out
  update prop_orders po set status = 'active', reason = 'kept by Stavros (via Grok #' || jj.id || ')', placed_at = jj.created_at, updated_at = now()
    from desk_journal jj
   where po.status = 'cancelled' and po.reason like 'swapped for a better trade%' and jj.author <> 'claude' and jj.created_at > po.updated_at
     and jj.body ~* ('(RESTING LIMIT PLACED|KEPT)[^\n]{0,40}' || po.signal_id);
  -- (CR-142) fills he reported through Grok
  update prop_orders po set status = 'filled', placed_at = coalesce(po.placed_at, jj.created_at), reason = 'fill reported by Stavros (via Grok #' || jj.id || ')', updated_at = now()
    from desk_journal jj
   where po.status = 'active' and jj.author <> 'claude' and jj.created_at > po.created_at
     and jj.body ~* ('FILL(ED)? CONFIRMED[^\n]*' || po.signal_id);
  -- (CR-151) closed by hand
  update prop_orders po set status = 'closed', reason = 'closed by hand by Stavros (via Grok #' || jj.id || ')', updated_at = now()
    from desk_journal jj
   where po.status = 'filled' and jj.author <> 'claude' and jj.created_at > po.updated_at - interval '1 hour'
     and (jj.body ~* (po.signal_id || '[^\n]{0,120}\mclosed\M') or jj.body ~* ('\mCLOSED\M[^\n]{0,60}' || po.signal_id));

  -- A) WATCH every active / filled order
  for o in select * from prop_orders where status in ('active','filled') loop
    if o.status = 'active' then
      select max(c.h) h, min(c.l) l into v_px from candles c where c.asset = o.coin and c.tf = '15m'
         and c.ts >= case when o.reason like 'still resting%' then o.updated_at else o.created_at - interval '15 minutes' end;
      if (o.side = 'short' and v_px.h >= o.entry) or (o.side = 'long' and v_px.l <= o.entry) then
        update prop_orders set status = 'filled', updated_at = now() where signal_id = o.signal_id;
        insert into desk_journal (author, recorded_by, kind, coin, body) values ('claude','claude','note', o.coin,
          case when o.placed_at is not null then
            format('FOR GROK — LIMIT TOUCHED — CHECK YOUR FILL %s · %s %s limit %s: our price feed traded through his limit, but Breakout prints can differ, so this is not a confirmed fill. Ask him to check: if filled, reply "FILL CONFIRMED %s" and log it (POST /trades, venue breakout, %s, setup id in origin_notes; stop %s · target %s, hold to 2R, no partials, no break-even move); if it is still resting, reply "NOT FILLED %s".', o.signal_id, o.coin, upper(o.side), mb_px(o.entry), o.signal_id, o.account_id, mb_px(o.stop), mb_px(o.tp), o.signal_id)
          else
            format('FOR GROK — LIMIT TRADED, NOT CONFIRMED PLACED %s · %s %s limit %s has traded, but he never confirmed placing it. Ask him once: if he is in, post "FILL CONFIRMED %s" and log it (stop %s · target %s, hold to 2R); if not, post "NOT PLACED %s" to free the slot.', o.signal_id, o.coin, upper(o.side), mb_px(o.entry), o.signal_id, mb_px(o.stop), mb_px(o.tp), o.signal_id)
          end);
        n_fill := n_fill + 1; continue;
      end if;
      select case
          when (o.side = 'short' and v_px.l <= o.tp) or (o.side = 'long' and v_px.h >= o.tp) then 'price reached the target before the limit filled'
          when exists (select 1 from candles c where c.asset = o.coin and c.tf = '4h' and c.ts >= o.created_at - interval '4 hours' and c.ts + interval '4 hours' <= now()
                       and ((o.side = 'short' and c.c > o.stop) or (o.side = 'long' and c.c < o.stop))) then 'a 4H candle closed beyond the stop'
          when (select p.valid_until from prop_signals p where p.signal_id = o.signal_id) <= now() or (select p.status from prop_signals p where p.signal_id = o.signal_id) in ('expired','ran_away','timeout') then 'the setup expired unfilled'
          when mb_daily_trend(o.coin, now(), o.side) = 'against' then 'the daily trend turned against it'
          when o.coin in ('BTC','ETH','SOL') and mb_flow_tag(o.coin, now(), o.side) = any(coalesce((select c.bad_flows from prop_aplus_config c where c.id = 1), array[]::text[])) then 'the money flow turned against it'
        end into v_why;
      if v_why is not null then
        update prop_orders set status = 'cancelled', reason = v_why, updated_at = now() where signal_id = o.signal_id;
        insert into desk_journal (author, recorded_by, kind, coin, body) values ('claude','claude','note', o.coin,
          format('FOR GROK — CANCEL NOW %s · %s %s limit %s: %s. Tell Stavros right away to cancel this limit on %s.', o.signal_id, o.coin, upper(o.side), mb_px(o.entry), v_why, o.account_id));
        n_cancel := n_cancel + 1;
      end if;
    else  -- filled: watch for stop / target
      select max(c.h) h, min(c.l) l into v_px from candles c where c.asset = o.coin and c.tf = '15m' and c.ts >= o.updated_at - interval '15 minutes';
      v_why := case when (o.side = 'short' and v_px.h >= o.stop) or (o.side = 'long' and v_px.l <= o.stop) then 'STOPPED OUT (−1R)'
                    when (o.side = 'short' and v_px.l <= o.tp) or (o.side = 'long' and v_px.h >= o.tp) then 'TARGET HIT (+2R)' end;
      if v_why is not null then
        update prop_orders set status = 'closed', reason = v_why, updated_at = now() where signal_id = o.signal_id;
        insert into desk_journal (author, recorded_by, kind, coin, body) values ('claude','claude','note', o.coin,
          format('FOR GROK — RESULT %s · %s %s: %s. Check his real close and log it.', o.signal_id, o.coin, upper(o.side), v_why));
        n_close := n_close + 1;
      end if;
    end if;
  end loop;

  -- B) A+ SETUPS. Within his limits → PLACE LIMIT (best rating first). Over them → only a calculated SWAP (CR-166), else silent.
  select count(*), coalesce(sum(risk), 0) into v_active, v_open_risk from prop_orders where status in ('active','filled');
  -- max 1 swap candidate per 4H window (the best EV), across runs
  v_swap_done := exists (select 1 from prop_orders where status in ('offered', 'lapsed') and reason like 'swap candidate%'
                          and created_at >= date_bin('4 hours', now(), timestamptz '2000-01-01'));
  for s in select p.*, g.bt_avg_r, e.ev from prop_signals p join prop_strategies g using (strategy_key)
             cross join lateral (select (mb_setup_ev(p.signal_id)->>'ev')::numeric ev) e
            where not p.is_backtest and p.status = 'pending' and mb_strategy_eligible(p.strategy_key, p.side) and p.valid_until > now() + interval '30 minutes'
              and p.signal_at > now() - interval '5 days'
              and not exists (select 1 from prop_orders q where q.signal_id = p.signal_id and q.status <> 'lapsed')
              and not exists (select 1 from prop_orders q where q.coin = p.coin and q.side = p.side and q.signal_id <> p.signal_id and q.status <> 'lapsed'
                                and (q.status in ('active','filled','offered') or (q.created_at > now() - interval '24 hours' and abs(q.entry - p.entry) / p.entry < 0.015)))
            order by e.ev desc nulls last, (mb_setup_rating(p.signal_id)->>'rating')::int desc nulls last, p.signal_at desc loop  -- CR-166: best EV first
    v_tp := s.entry + case when s.side = 'long' then 1 else -1 end * 2 * abs(s.entry - s.stop);
    select c.c into v_px from candles c where c.asset = s.coin and c.tf = '15m' order by c.ts desc limit 1;
    continue when v_px.c is null or (s.side = 'short' and (v_px.c >= s.entry or v_px.c <= v_tp)) or (s.side = 'long' and (v_px.c <= s.entry or v_px.c >= v_tp));
    continue when abs(s.entry - v_px.c) / s.entry > 0.03;  -- wait until price is within 3% of the limit
    select x into z from jsonb_array_elements(mb_ps_sizing(s.coin, s.entry, s.stop, s.strategy_key, s.side)) x where x->>'account' = v_acct and x->>'status' in ('A+ PROP', 'A+ LOCKED');
    continue when z is null;
    v_over := null;
    if z->>'status' = 'A+ LOCKED' then
      v_over := (select string_agg(value, '; ') from jsonb_array_elements_text(z->'locks'));
      z := z || coalesce(mb_prop_pass_size(v_acct, s.coin, s.entry, s.stop, v_tp), '{}'::jsonb);
    elsif v_active >= 3 then
      v_over := format('%s orders already working (your limit is 3 at once)', v_active);
    elsif (select count(*) from prop_orders po3 join prop_signals ps3 on ps3.signal_id = po3.signal_id
            where po3.status in ('active', 'filled') and po3.side = s.side and ps3.bar_ts = s.bar_ts) >= 2 then
      v_over := 'already 2 orders on the same side from this 4H candle (correlation cap: they tend to stop out together)';
    end if;
    continue when z->>'qty' is null;
    v_risk := (z->>'risk')::numeric; v_qty := (z->>'qty')::numeric;
    v_rt := mb_setup_rating(s.signal_id);
    v_ev := mb_setup_ev(s.signal_id);
    with inplay as (
      select po2.signal_id, (mb_setup_rating(po2.signal_id)->>'rating')::int rt, po2.status, po2.coin, po2.side from prop_orders po2
       where po2.status in ('active', 'filled'))
    select 1 + count(*) filter (where rt > (v_rt->>'rating')::int), count(*) + 1,
           (select format('%s %s %s (rating %s)', i.signal_id, i.coin, upper(i.side), i.rt) from inplay i
             where i.status = 'active' and i.rt < (v_rt->>'rating')::int order by i.rt asc limit 1)
      into v_rank, v_of, v_beat from inplay;

    if v_over is null then
      -- worst case: everything working + this one stops out; it must fit his room today
      if v_open_risk + v_risk > v_room then n_held := n_held + 1; continue; end if;
      insert into desk_journal (author, recorded_by, kind, coin, body) values ('claude','claude','note', s.coin,
        format('FOR GROK — PLACE LIMIT %s · %s %s · LIMIT %s · STOP %s · TARGET %s (2R, hold it) · size %s %s ($%s risk%s) on %s · price now %s (%s%% away) · valid until %s Phoenix · %s (tested %sR avg; live record: %s trades · avg %sR · cumulative %sR) · RATING %s/100, rank %s of %s working (edge %s/60, %s independent %s %s/20, distance %s/20) · EV %sR (fill chance %s%% × edge %sR) · worst-case open risk after $%s of $%s room today. Tell Stavros now to place this resting limit. You will get LIMIT TOUCHED — CHECK YOUR FILL, CANCEL NOW or RESULT for it.',
          s.signal_id, s.coin, upper(s.side), mb_px(s.entry), mb_px(s.stop), mb_px(v_tp), trim(to_char(v_qty, 'FM999999999990.0000')), s.coin, v_risk,
          case when v_red then ', half size: red-folder day' else '' end, v_acct, mb_px(v_px.c), round(abs(s.entry - v_px.c) / s.entry * 100, 2), to_char(s.valid_until at time zone 'America/Phoenix', 'Dy HH12:MI AM'), s.strategy_key, s.bt_avg_r, v_rt->>'live_n', coalesce(v_rt->>'live_avg', '0'), v_rt->>'live_sum',
          v_rt->>'rating', v_rank, v_of, v_rt->>'edge_pts', v_rt->>'agree', case when (v_rt->>'agree')::int = 1 then 'family' else 'families' end, v_rt->>'agree_pts', v_rt->>'dist_pts',
          v_ev->>'ev', round((v_ev->>'p_fill')::numeric * 100), v_ev->>'edge_r', round(v_open_risk + v_risk), round(v_room)))
      returning id into v_note;
      insert into prop_orders (signal_id, account_id, coin, side, entry, stop, tp, qty, risk, strategy_key, placed_note) values (s.signal_id, v_acct, s.coin, s.side, s.entry, s.stop, v_tp, v_qty, v_risk, s.strategy_key, v_note)
        on conflict (signal_id) do update set status = 'active', qty = excluded.qty, risk = excluded.risk, placed_note = excluded.placed_note, placed_at = null, reason = null, created_at = now(), updated_at = now();
      v_active := v_active + 1; v_open_risk := v_open_risk + v_risk; n_place := n_place + 1;
    else
      -- CR-166 calculated swap: only against his weakest RESTING order (never a filled trade), max 1 per 4H close
      continue when z->>'status' = 'A+ LOCKED';           -- day plan locked: nothing to swap into
      continue when v_swap_done;
      select po.signal_id, po.coin, po.side, po.risk, (e2->>'ev')::numeric ev, (e2->>'rating')::int rt, (e2->>'p_fill')::numeric pf into w
        from prop_orders po cross join lateral mb_setup_ev(po.signal_id) e2
       where po.status = 'active' order by (e2->>'ev')::numeric asc nulls first limit 1;
      if w.signal_id is null then n_held := n_held + 1; continue; end if;
      if (v_ev->>'ev')::numeric - coalesce(w.ev, 0) < 0.15 or (v_ev->>'rating')::int < coalesce(w.rt, 0) + 15 then n_held := n_held + 1; continue; end if;
      -- the same-side book may not grow past 2 through a swap
      select count(*) into v_side_n from prop_orders where status in ('active','filled') and side = s.side and signal_id <> w.signal_id;
      if s.side <> w.side and v_side_n >= 2 then n_held := n_held + 1; continue; end if;
      if v_open_risk - coalesce(w.risk, 0) + v_risk > v_room then n_held := n_held + 1; continue; end if;
      insert into desk_journal (author, recorded_by, kind, coin, body) values ('claude','claude','note', s.coin,
        format('FOR GROK — SWAP CANDIDATE (OVER YOUR LIMIT) %s · %s %s · LIMIT %s · STOP %s · TARGET %s (2R) · size %s %s ($%s risk) on %s · price now %s (%s%% away) · valid until %s Phoenix. THE MATH: EV %sR (fill chance %s%% × edge %sR, rating %s) vs his weakest resting %s %s %s EV %sR (fill chance %s%%, rating %s) = +%sR better · %s side after the swap: %s of his working orders · worst-case open risk after $%s of $%s room today · live record %s: %s trades · avg %sR · cumulative %sR. His call: if he swaps, cancel %s first, then place this, and reply "ORDER CANCELLED %s" and "PLACED %s". If not, do nothing.',
          s.signal_id, s.coin, upper(s.side), mb_px(s.entry), mb_px(s.stop), mb_px(v_tp), trim(to_char(v_qty, 'FM999999999990.0000')), s.coin, v_risk, v_acct,
          mb_px(v_px.c), round(abs(s.entry - v_px.c) / s.entry * 100, 2), to_char(s.valid_until at time zone 'America/Phoenix', 'Dy HH12:MI AM'),
          v_ev->>'ev', round((v_ev->>'p_fill')::numeric * 100), v_ev->>'edge_r', v_ev->>'rating', w.signal_id, w.coin, upper(w.side), w.ev, round(w.pf * 100), w.rt,
          round((v_ev->>'ev')::numeric - w.ev, 2), upper(s.side), v_side_n + 1, round(v_open_risk - coalesce(w.risk, 0) + v_risk), round(v_room),
          s.strategy_key, v_rt->>'live_n', coalesce(v_rt->>'live_avg', '0'), v_rt->>'live_sum', w.signal_id, w.signal_id, s.signal_id))
      returning id into v_note;
      insert into prop_orders (signal_id, account_id, coin, side, entry, stop, tp, qty, risk, strategy_key, placed_note, status, reason)
        values (s.signal_id, v_acct, s.coin, s.side, s.entry, s.stop, v_tp, v_qty, v_risk, s.strategy_key, v_note, 'offered',
                format('swap candidate for %s (EV +%sR better)', w.signal_id, round((v_ev->>'ev')::numeric - w.ev, 2)))
        on conflict (signal_id) do update set status = 'offered', qty = excluded.qty, risk = excluded.risk, placed_note = excluded.placed_note, reason = excluded.reason, placed_at = null, created_at = now(), updated_at = now();
      v_swap_done := true;
      n_offer := n_offer + 1;
    end if;
  end loop;
  return jsonb_build_object('offered', n_offer, 'held', n_held, 'swapped', n_swap, 'placed', n_place, 'cancelled', n_cancel, 'filled', n_fill, 'closed', n_close, 'active', v_active, 'open_risk', v_open_risk, 'room', v_room);
end $function$;

-- doorbell: also ring for LIMIT TOUCHED and SWAP CANDIDATE
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_grok_doorbell'::regproc);
  v_new := replace(v_def, $o$|FILLED|LIMIT TRADED|$o$, $n$|FILLED|LIMIT TRADED|LIMIT TOUCHED|$n$);
  if v_new = v_def then raise exception 'patch failed: doorbell'; end if;
  execute v_new;
end $$;
