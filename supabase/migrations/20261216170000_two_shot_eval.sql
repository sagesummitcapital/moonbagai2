-- CR-168 "2-SHOT EVAL" (Stavros via Grok #1905 9:22 AM: "Get it all set up with Claude before I purchase ... Have Claude build, then we run it";
-- #1906 9:25 AM: shot 1 risk = 2.7% of start, locked). Built BEFORE he buys; nothing changes for BRK-PRO-10K-2.
-- FIRM RULE (Breakout help center, checked 12/16): only ONE Breakout Evaluation may be traded at a time, so the new eval can only start once
-- BRK-PRO-10K-2 is no longer an evaluation (passed, breached or closed). The desk therefore runs one evaluation at a time, in its mode.
-- Mode two_shot (prop_pass_rules.mode):
--   shot 1 = shot1_risk_pct (2.7%) of the starting balance; after a loss, shot 2 = shot2_risk_pct (2.0%) and only after the next daily reset;
--   after a win, the size that finishes the target at 2R, never above shot 1.
--   EVERY shot is capped per setup so stop + fees (0.08% round trip) + stop slippage (slip_pct, 0.10%) stays $10 inside BOTH the firm daily
--   loss room and the static floor room: cap = (min(daily room, floor room) - 10) / (1 + (0.0008 + slip) x entry / stop distance).
--   One trade at a time, highest-EV A+ only (CR-166/167 ranking and the +0.20R EV floor), hold to 2R; nothing else is sent; no swaps.

alter table public.prop_pass_rules add column if not exists mode text not null default 'standard';
alter table public.prop_pass_rules add column if not exists shot1_risk_pct numeric;
alter table public.prop_pass_rules add column if not exists shot2_risk_pct numeric;
alter table public.prop_pass_rules add column if not exists slip_pct numeric not null default 0.10;

create or replace function public.mb_two_shot_size(p_account text, p_coin text, p_entry numeric, p_stop numeric, p_tp numeric)
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare s record; r record; v_unit numeric := abs(p_entry - p_stop); v_rr numeric; v_n int; v_last record; v_shot int; v_base numeric; v_usable numeric;
  v_cost numeric; v_cap numeric; v_risk numeric; v_qty numeric; v_dp int; v_lev numeric; v_lcap numeric; v_why text[] := '{}';
begin
  select * into s from v_prop_status where account_id = p_account;
  select * into r from prop_pass_rules where account_id = p_account;
  if s.account_id is null or r.account_id is null or v_unit = 0 then return null; end if;
  v_rr := abs(p_tp - p_entry) / v_unit;
  select count(*) into v_n from trades where venue = 'breakout' and prop_account_id = p_account and status = 'closed';
  select realized_pnl, closed_at into v_last from trades where venue = 'breakout' and prop_account_id = p_account and status = 'closed' order by closed_at desc limit 1;
  v_shot := v_n + 1;
  if v_n = 0 then
    v_base := s.starting_balance * r.shot1_risk_pct / 100; v_why := v_why || format('shot 1: %s%% of start', r.shot1_risk_pct);
  elsif v_last.realized_pnl < 0 then
    if v_last.closed_at >= s.day_start then
      return jsonb_build_object('account', p_account, 'shot', v_shot, 'risk', null, 'qty', null, 'parked', true,
        'notes', jsonb_build_array(format('shot %s waits for the daily reset (%s Phoenix) after a loss', v_shot, to_char(s.day_resets_at at time zone 'America/Phoenix', 'Dy HH12:MI AM'))));
    end if;
    v_base := s.starting_balance * r.shot2_risk_pct / 100; v_why := v_why || format('shot %s after a loss: %s%% of start', v_shot, r.shot2_risk_pct);
  else
    v_base := least(s.to_target / greatest(v_rr * 0.97, 1), s.starting_balance * r.shot1_risk_pct / 100);
    v_why := v_why || format('shot %s after a win: sized to finish the $%s left at %sR', v_shot, round(s.to_target), round(v_rr, 1));
  end if;
  -- cap: one stop + fees + slippage must stay $10 inside the firm daily loss room and the floor room
  v_usable := least(coalesce(s.room_today, 0), coalesce(s.room_to_floor, 0)) - 10;
  v_cost := (0.0008 + r.slip_pct / 100) * p_entry / v_unit;
  v_cap := v_usable / (1 + v_cost);
  v_risk := floor(least(v_base, v_cap));
  if v_cap < v_base then v_why := v_why || format('capped at $%s: stop + fees + slippage must stay inside $%s of room', floor(v_cap), round(v_usable + 10)); end if;
  v_dp := case when p_entry >= 1000 then 4 when p_entry >= 10 then 2 when p_entry >= 1 then 1 else 0 end;
  v_qty := case when v_risk >= 25 then floor(v_risk / (v_unit + p_entry * 0.0008) * power(10, v_dp)) / power(10, v_dp) end;
  v_lcap := mb_prop_max_leverage(p_account, p_coin);
  v_lev := case when v_qty is not null and s.equity > 0 then round(v_qty * p_entry / s.equity, 1) end;
  return jsonb_build_object('account', p_account, 'shot', v_shot, 'risk', v_risk, 'qty', v_qty, 'parked', v_qty is null, 'min_risk', 25,
    'leverage', v_lev, 'cap', v_lcap, 'over_cap', v_lev > v_lcap, 'rr', round(v_rr, 2), 'fee_r', round(0.0008 * p_entry / v_unit, 3),
    'worst_case_usd', case when v_qty is not null then round(v_qty * (v_unit + p_entry * (0.0008 + r.slip_pct / 100)), 2) end,
    'room_usd', round(v_usable + 10, 2), 'at_tp_usd', case when v_qty is not null then round(v_qty * abs(p_tp - p_entry), 2) end, 'to_target', s.to_target, 'notes', to_jsonb(v_why));
end $$;
revoke all on function public.mb_two_shot_size(text, text, numeric, numeric, numeric) from public, anon, authenticated;

-- the sizer the desk already uses hands two_shot accounts to the 2-shot math
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_prop_pass_size'::regproc);
  v_new := replace(v_def, $o$  if s.account_id is null or r.account_id is null then return null; end if;$o$,
    $n$  if s.account_id is null or r.account_id is null then return null; end if;
  if r.mode = 'two_shot' then return mb_two_shot_size(p_account, p_coin, p_entry, p_stop, p_tp); end if;  -- CR-168$n$);
  if v_new = v_def then raise exception 'patch failed: pass_size'; end if;
  execute v_new;

  -- desk: in a two_shot account, one trade at a time, best EV only, no swap offers
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$    v_over := null;
    if z->>'status' = 'A+ LOCKED' then$o$, $n$    v_over := null;
    if v_mode = 'two_shot' and v_active >= 1 then continue; end if;  -- CR-168: one trade at a time, nothing else sent
    if z->>'status' = 'A+ LOCKED' then$n$);
  v_new := replace(v_new, $o$  v_red := coalesce((v_plan->>'red_day')::boolean, false);$o$,
    $n$  v_red := coalesce((v_plan->>'red_day')::boolean, false);
  v_mode := coalesce((select mode from prop_pass_rules where account_id = v_acct), 'standard');$n$);
  v_new := replace(v_new, $o$v_swap_done boolean := false;$o$, $o$v_swap_done boolean := false; v_mode text;$o$);
  v_new := replace(v_new, $o$    elsif v_open_risk + coalesce((z->>'risk')::numeric, 0) > v_room then$o$,
                          $n$    elsif v_mode <> 'two_shot' and v_open_risk + coalesce((z->>'risk')::numeric, 0) > v_room then$n$);
  v_new := replace(v_new, $o$      if v_open_risk + v_risk > v_room then n_held := n_held + 1; continue; end if;$o$,
                          $n$      if v_mode <> 'two_shot' and v_open_risk + v_risk > v_room then n_held := n_held + 1; continue; end if;  -- 2-shot: the cap is in the sizer$n$);
  if v_new not like '%v_mode <> ''two_shot'' and v_open_risk + coalesce%' or v_new not like '%2-shot: the cap is in the sizer%' then raise exception 'patch failed: desk room'; end if;
  if v_new not like '%CR-168: one trade at a time%' or v_new not like '%v_mode := coalesce%' or v_new not like '%v_mode text;%' then raise exception 'patch failed: desk'; end if;
  execute v_new;
end $$;

-- plan state (what /prop and /prop/check show): a two_shot account's allowed risk is its shot size inside the firm room, not the $100-buffer rule
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_prop_plan_state(text)'::regprocedure);
  v_new := replace(v_def, $o$  if v_last_loss_risk is not null then v_allowed := least(v_allowed, v_last_loss_risk); end if;$o$,
    $n$  if exists (select 1 from prop_pass_rules pr where pr.account_id = p_account and pr.mode = 'two_shot') then  -- CR-168
    v_allowed := least(r.risk_cap_usd, v_floor_room - 10, v_firm_room - 10);
  elsif v_last_loss_risk is not null then v_allowed := least(v_allowed, v_last_loss_risk); end if;$n$);
  if v_new = v_def then raise exception 'patch failed: plan_state'; end if;
  execute v_new;
end $$;

-- one call to seed the new account once he has bought it (values from his Breakout dashboard)
create or replace function public.mb_seed_two_shot(p_account text, p_program text, p_order_ref text, p_fee numeric,
  p_start numeric default 10000, p_target_pct numeric default 10, p_daily_pct numeric default 3, p_dd_pct numeric default 6, p_opened timestamptz default now())
 returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from prop_accounts where firm_key = 'breakout' and stage = 'evaluation' and closed_at is null and account_id <> p_account) then
    raise exception 'Another Breakout evaluation is still open (%). Breakout allows one evaluation at a time: close it first.',
      (select string_agg(account_id, ', ') from prop_accounts where firm_key = 'breakout' and stage = 'evaluation' and closed_at is null and account_id <> p_account);
  end if;
  insert into prop_accounts (account_id, firm, program, wallet_name, order_ref, stage, starting_balance, profit_target_pct, max_daily_loss_pct, daily_loss_basis,
      max_drawdown_pct, drawdown_type, max_leverage, profit_split_pct, daily_reset_utc_hour, daily_reset_utc_minute, fee_paid, opened_at, risk_guidance_low_pct,
      risk_guidance_high_pct, unlisted_max_leverage, daily_loss_measure, firm_key, notes)
  values (p_account, 'Breakout (Kraken)', p_program, p_program, p_order_ref, 'evaluation', p_start, p_target_pct, p_daily_pct, 'prior_day_balance',
      p_dd_pct, 'static', 10, 80, 0, 30, p_fee, p_opened, 2.0, 2.7, 2, 'equity', 'breakout',
      'CR-168 2-SHOT EVAL: shot 1 2.7% of start, shot 2 2.0% after the reset, each capped inside the daily-loss and floor room incl. fees + slippage; one trade at a time; hold to 2R.');
  insert into prop_plan_rules (account_id, risk_cap_usd, floor_divisor, day_stop_usd, max_trades_day, max_losses_day, night_start_hour, night_end_hour, cooloff_min,
      near_target_usd, near_target_cap_usd, min_rr, tp_r, alert_r, ny_start, ny_end)
  values (p_account, round(p_start * 0.027), 1, round(p_start * p_daily_pct / 100), 99, 2, 24, 0, 30, 0, round(p_start * 0.027), 2, 2, 1, '00:00', '23:59');
  insert into prop_pass_rules (account_id, pass_mode, room_frac, max_risk_pct_eq, min_risk, half_until_proven, half_after_loss, window_start, window_end, min_r,
      trades_per_day, weekly_loss_stop, mode, shot1_risk_pct, shot2_risk_pct, slip_pct)
  values (p_account, true, 1, 2.7, 25, false, false, '00:00', '23:59', 2, 99, 99, 'two_shot', 2.7, 2.0, 0.10);
  return jsonb_build_object('seeded', p_account, 'next', 'post a balance/equity snapshot (POST /prop snapshot) so the plan state is not STALE');
end $$;
revoke all on function public.mb_seed_two_shot(text, text, text, numeric, numeric, numeric, numeric, numeric, timestamptz) from public, anon, authenticated;

-- an account that is no longer live (passed, breached, closed) leaves no working orders behind on the desk
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$  v_mode := coalesce((select mode from prop_pass_rules where account_id = v_acct), 'standard');$o$,
    $n$  v_mode := coalesce((select mode from prop_pass_rules where account_id = v_acct), 'standard');
  update prop_orders set status = 'cancelled', reason = 'account no longer live', updated_at = now()
   where status in ('active', 'filled', 'offered') and account_id <> v_acct;  -- CR-168: one evaluation at a time$n$);
  if v_new = v_def then raise exception 'patch failed: account cleanup'; end if;
  execute v_new;
end $$;

-- PLACE LIMIT text in a two_shot account: show the shot, its cap, and stop + fees + slippage against the firm room (not the 10K-2 budget)
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$worst-case open risk after $%s of $%s room today. Tell Stavros now$o$,
                          $o$worst-case open risk after $%s of $%s room today%s. Tell Stavros now$o$);
  v_new := replace(v_new, $o$v_ev->>'edge_r', round(v_open_risk + v_risk), round(v_room)))$o$,
    $n$v_ev->>'edge_r',
          case when v_mode = 'two_shot' then round(coalesce((z->>'worst_case_usd')::numeric, v_risk)) else round(v_open_risk + v_risk) end,
          case when v_mode = 'two_shot' then round(coalesce((z->>'room_usd')::numeric, v_room)) else round(v_room) end,
          case when v_mode = 'two_shot' then format(' (stop + fees + 0.1%% slippage vs the firm daily/floor room) · 2-SHOT EVAL SHOT %s: %s · ONE TRADE AT A TIME, hold to 2R, no partials',
            z->>'shot', (select string_agg(value, '; ') from jsonb_array_elements_text(coalesce(z->'notes', '[]'::jsonb)))) else '' end))$n$);
  if v_new not like '%2-SHOT EVAL SHOT%' or v_new not like '%room today\%s. Tell%' escape '\' then raise exception 'patch failed: two-shot text'; end if;
  execute v_new;
end $$;

-- the per-account sizer passes the 2-shot fields through (a red-folder half size also halves the worst case)
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_ps_sizing(text, numeric, numeric, text, text)'::regprocedure);
  v_new := replace(v_def, $o$z := z || jsonb_build_object('risk', floor((z->>'risk')::numeric / 2), 'qty', round((z->>'qty')::numeric / 2, 4));$o$,
    $o$z := z || jsonb_build_object('risk', floor((z->>'risk')::numeric / 2), 'qty', round((z->>'qty')::numeric / 2, 4),
          'worst_case_usd', round((z->>'worst_case_usd')::numeric / 2, 2), 'notes', coalesce(z->'notes', '[]'::jsonb) || '["half size: red-folder day"]'::jsonb);$o$);
  v_new := replace(v_new, $o$'tp_3r', round(v_tp, 8), 'notes', z->'notes',$o$,
    $o$'tp_3r', round(v_tp, 8), 'notes', z->'notes', 'shot', z->'shot', 'worst_case_usd', z->'worst_case_usd', 'room_usd', z->'room_usd',$o$);
  if v_new not like '%''shot'', z->''shot''%' or v_new not like '%half size: red-folder day"]%' then raise exception 'patch failed: ps_sizing'; end if;
  execute v_new;
end $$;

-- 12/16 10:09 AM Stavros: "i can buy another eval it doesnt count against rules. its just a whole new eval" — his call.
-- The seed no longer refuses while 10K-2 is open, and the desk only clears orders of accounts that are actually closed.
-- The desk serves the newest live account (the new eval once seeded).
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_seed_two_shot(text, text, text, numeric, numeric, numeric, numeric, numeric, timestamptz)'::regprocedure);
  v_new := regexp_replace(v_def, '  if exists \(select 1 from prop_accounts where firm_key = ''breakout'' and stage = ''evaluation''.*?  end if;\n', '', 's');
  if v_new = v_def then raise exception 'patch failed: seed'; end if;
  execute v_new;
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$   where status in ('active', 'filled', 'offered') and account_id <> v_acct;  -- CR-168: one evaluation at a time$o$,
    $n$   where status in ('active', 'filled', 'offered') and account_id <> v_acct
     and account_id in (select account_id from prop_accounts where closed_at is not null or stage not in ('evaluation', 'funded'));  -- CR-168: closed accounts only$n$);
  if v_new = v_def then raise exception 'patch failed: desk cleanup'; end if;
  execute v_new;
end $$;
