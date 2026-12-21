-- CR-174. Stavros 12/21: "yes i want 1-2 trades, based on ranking, and if a better setup comes along, we can replace open limit orders".
-- Replaces CR-169's one trade at a time. Up to max_slots working orders (resting limits + open positions) on a two-shot account.
-- Floor watch: each new trade is sized inside the room left AFTER the worst case of the orders already working.
-- When the slots are full, a clearly better setup (EV +0.15R and rating +15) is offered as a swap for the weakest RESTING limit, never a filled one.
alter table public.prop_pass_rules add column if not exists max_slots int not null default 1;
update public.prop_pass_rules set max_slots = 2 where mode = 'two_shot';

do $$
declare v_def text; v_new text;
begin
  -- 1) sizer: subtract the worst case of the other working orders on this account
  v_def := pg_get_functiondef('public.mb_two_shot_size(text,text,numeric,numeric,numeric)'::regprocedure);
  v_new := replace(v_def, $o$  v_usable := least(coalesce(s.room_today, 0), coalesce(s.room_to_floor, 0)) - 10;$o$,
$n$  v_usable := least(coalesce(s.room_today, 0), coalesce(s.room_to_floor, 0)) - 10
    - coalesce((select sum(po.qty * (abs(po.entry - po.stop) + po.entry * (0.0008 + r.slip_pct / 100))) from prop_orders po
                 where po.account_id = p_account and po.status in ('active', 'filled') and not (po.coin = p_coin and po.entry = p_entry)), 0);  -- CR-174 floor watch$n$);
  if v_new = v_def then raise exception 'patch failed: sizer'; end if;
  v_new := replace(v_new, $o$capped at $%s: stop + fees + slippage must stay inside $%s of room', floor(v_cap), round(v_usable + 10))$o$,
                          $n$capped at $%s: stop + fees + slippage must stay inside $%s of room left after the other working orders', floor(v_cap), round(v_usable + 10))$n$);
  execute v_new;

  -- 2) desk: slots instead of one at a time; full slots go to the swap check
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$    if v_mode = 'two_shot' and v_active >= 1 then continue; end if;  -- CR-168: one trade at a time, nothing else sent
    if z->>'status' = 'A+ LOCKED' then$o$,
$n$    if v_mode = 'two_shot' and v_active >= v_slots then  -- CR-174: slots full; only a swap for a resting limit
      continue when not exists (select 1 from prop_orders where status = 'active');
      v_over := format('all %s slots are in use', v_slots);
    elsif z->>'status' = 'A+ LOCKED' then$n$);
  if v_new = v_def then raise exception 'patch failed: desk slots'; end if;
  v_def := v_new;
  v_new := replace(v_def, $o$  v_mode := coalesce((select mode from prop_pass_rules where account_id = v_acct), 'standard');$o$,
$n$  v_mode := coalesce((select mode from prop_pass_rules where account_id = v_acct), 'standard');
  v_slots := coalesce((select max_slots from prop_pass_rules where account_id = v_acct), 1);$n$);
  if v_new = v_def then raise exception 'patch failed: desk mode'; end if;
  v_def := v_new;
  v_new := replace(v_def, $o$v_mode text; n_held int := 0;$o$, $n$v_mode text; n_held int := 0; v_slots int;$n$);
  if v_new = v_def then raise exception 'patch failed: desk declare'; end if;
  v_def := v_new;
  v_new := replace(v_def, $o$ · ONE TRADE AT A TIME, hold to 2R, no partials'$o$, $n$ · UP TO %s TRADES AT A TIME (limits + open), hold to 2R, no partials'$n$);
  if v_new = v_def then raise exception 'patch failed: desk text'; end if;
  v_def := v_new;
  v_new := replace(v_def, $o$z->>'shot', (select string_agg(value, '; ') from jsonb_array_elements_text(coalesce(z->'notes', '[]'::jsonb)))) else '' end))$o$,
                          $n$z->>'shot', (select string_agg(value, '; ') from jsonb_array_elements_text(coalesce(z->'notes', '[]'::jsonb))), v_slots) else '' end))$n$);
  if v_new = v_def then raise exception 'patch failed: desk text arg'; end if;
  execute v_new;

  -- 3) wording in the order book and hourly note
  v_def := pg_get_functiondef('public.mb_order_book_text'::regproc);
  v_new := replace(v_def, $o$working; one trade at a time, CR-169$o$, $n$working; up to 2 at a time, CR-174$n$);
  if v_new = v_def then raise exception 'patch failed: book'; end if;
  execute v_new;
  v_def := pg_get_functiondef('public.mb_hourly_setups'::regproc);
  v_new := replace(v_def, $o$one trade at a time, hold to 2R$o$, $n$up to 2 trades at a time (limits + open, best ranked first; a better setup can replace a resting limit), hold to 2R$n$);
  if v_new = v_def then raise exception 'patch failed: hourly'; end if;
  execute v_new;
end $$;

-- Part 2: when both slots are full, size the challenger as if the weakest resting limit were cancelled,
-- so a swap can still be offered (the sizer skips the order named in mb.size_exclude).
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_two_shot_size(text,text,numeric,numeric,numeric)'::regprocedure);
  v_new := replace(v_def, $o$and not (po.coin = p_coin and po.entry = p_entry)), 0);  -- CR-174 floor watch$o$,
    $n$and not (po.coin = p_coin and po.entry = p_entry) and po.signal_id is distinct from nullif(current_setting('mb.size_exclude', true), '')), 0);  -- CR-174 floor watch$n$);
  if v_new = v_def then raise exception 'patch failed: sizer exclude'; end if;
  execute v_new;
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$    select x into z from jsonb_array_elements(mb_ps_sizing($o$,
$n$    perform set_config('mb.size_exclude', coalesce(case when v_mode = 'two_shot' and v_active >= v_slots then
      (select po.signal_id from prop_orders po cross join lateral mb_setup_ev(po.signal_id) e2 where po.status = 'active'
        order by (e2->>'ev')::numeric asc nulls first limit 1) end, ''), true);  -- CR-174: size a swap as if the weakest limit were gone
    select x into z from jsonb_array_elements(mb_ps_sizing($n$);
  if v_new = v_def then raise exception 'patch failed: desk exclude'; end if;
  v_new := replace(v_new, $o$  return jsonb_build_object('offered', n_offer,$o$, $n$  perform set_config('mb.size_exclude', '', true);
  return jsonb_build_object('offered', n_offer,$n$);
  execute v_new;
end $$;

-- Part 3: on a 2-shot account the swap skips the old plan-room check (the sizer above already keeps a double stop inside the floor).
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$      if v_open_risk - coalesce(w.risk, 0) + v_risk > v_room then n_held := n_held + 1; continue; end if;$o$,
    $n$      if v_mode <> 'two_shot' and v_open_risk - coalesce(w.risk, 0) + v_risk > v_room then n_held := n_held + 1; continue; end if;  -- CR-174: 2-shot sizer already keeps a double stop inside the floor$n$);
  if v_new = v_def then raise exception 'patch failed: swap room'; end if;
  execute v_new;
end $$;
