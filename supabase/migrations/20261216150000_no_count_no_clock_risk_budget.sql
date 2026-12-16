-- Stavros 12/16 6:28 AM: "use best judgement on what trades get to me. also no time limit or trade number limit, use better calculation"
-- CR-167:
-- 1) No trade-count limits on BRK-PRO-10K-2: the 3-at-once and 3-a-day caps are gone (prop_plan_rules.max_trades_day = 99 so /prop,
--    /prop/check, the plan state and the logging trigger agree; mb_aplus_locks no longer counts trades).
--    In their place, a RISK BUDGET: a new order goes out only if the worst case (every working order + this one stops out) fits his room
--    today = the tightest of: his $240 day stop room, the firm daily-loss room minus a $100 buffer, and the room to the floor.
--    At $60 a trade that is about 4 working orders on a clean day, fewer after a red trade; it frees up as trades close.
-- 2) No time-of-day blocks: learned "session" (hour-of-day) rules are ignored and switched off; any other learned block (side, trend,
--    flow, coin) needs 50+ paper trades (CR-157). Strategy-level records are unchanged.
-- 3) Best judgement on what reaches him: a setup must have EV >= +0.20R (fill chance x shrunk edge) to be sent at all.
-- KEPT (risk, not counts or clock): $60 max risk, 2 real losses (-0.25R or worse) end the day, $240 day stop, 30-min cool-off after a
--    loss, firm daily-loss limit and floor, correlation cap (2 same-side orders per 4H candle), the swap rule (CR-166) when the budget is full.

update public.prop_plan_rules set max_trades_day = 99, updated_at = now() where account_id = 'BRK-PRO-10K-2';
update public.prop_filter_rules set active = false where kind = 'session' and active;

create or replace function public.mb_aplus_locks(p_account text) returns text[] language plpgsql stable security definer set search_path to 'public' as $function$
declare v_day timestamptz := date_bin('1 day', now() - interval '30 minutes', timestamptz '2000-01-01 00:00+00') + interval '30 minutes';
  l_day int; v text[] := '{}';
begin
  -- CR-167: no trade-count locks; 2 real losses still end the day (the risk budget in the desk handles how many can be working)
  select count(*) filter (where status = 'closed' and mb_is_loss(realized_pnl, risk_dollars)) into l_day
    from trades where venue = 'breakout' and prop_account_id = p_account and opened_at >= v_day and status not in ('pending','cancelled','canceled');
  if l_day >= 2 then v := v || '2 losses today — done for the day'::text; end if;
  return v;
end $function$;

do $$
declare v_def text; v_new text;
begin
  -- mb_aplus: no hour-of-day blocks; other learned blocks need 50+ trades
  v_def := pg_get_functiondef('public.mb_aplus(text,text,text)'::regprocedure);
  v_new := replace(v_def, $o$for v_rule in select * from prop_filter_rules where active and action = 'block' and kind <> 'strategy'$o$,
                          $n$for v_rule in select * from prop_filter_rules where active and action = 'block' and kind not in ('strategy', 'session') and n >= 50$n$);
  if v_new = v_def then raise exception 'patch failed: mb_aplus'; end if;
  execute v_new;

  -- desk: risk budget instead of "3 at once", EV floor, room measured before the desk's own working risk
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$  v_room := least(coalesce((v_plan->>'room_to_day_stop')::numeric, 240), coalesce((v_plan->>'room_to_firm_daily')::numeric, 240));$o$,
    $n$  -- CR-167 room today before any open risk (the desk adds its own working orders): tightest of day stop, firm daily - $100 buffer, floor
  v_room := coalesce((v_plan->>'open_risk')::numeric, 0) + least(coalesce((v_plan->>'room_to_day_stop')::numeric, 0),
              coalesce((v_plan->>'room_to_firm_daily')::numeric, 0) - 100, coalesce((v_plan->>'room_to_floor')::numeric, 0));$n$);
  v_new := replace(v_new, $o$    elsif v_active >= 3 then
      v_over := format('%s orders already working (your limit is 3 at once)', v_active);$o$,
    $n$    elsif v_open_risk + coalesce((z->>'risk')::numeric, 0) > v_room then
      v_over := format('risk budget full: %s working orders, $%s worst case + $%s would exceed your $%s room today', v_active, round(v_open_risk), round((z->>'risk')::numeric), round(v_room));$n$);
  v_new := replace(v_new, $o$    continue when z is null;
    v_over := null;$o$, $n$    continue when z is null;
    continue when coalesce(s.ev, 0) < 0.20;  -- CR-167: not worth his attention below +0.20R expected
    v_over := null;$n$);
  if v_new like '%your limit is 3 at once%' or v_new not like '%risk budget full%' or v_new not like '%s.ev, 0) < 0.20%' or v_new not like '%firm daily - $100 buffer%' then
    raise exception 'patch failed: desk';
  end if;
  execute v_new;
end $$;
