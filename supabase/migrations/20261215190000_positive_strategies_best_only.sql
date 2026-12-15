-- Stavros 12/15: "yes to 1-3" and "For 4, I want all positive strategies scanning at all times, but rank the setups and only
-- send me the best. and constantly review and refine this process so eventually the setups you send print cash for me".
-- (CR-155) scratch ≠ loss: only a close at -0.25R or worse counts as a loss (risk unknown → $60).
-- (CR-156) correlation cap: at most 2 of his orders on the same side from the same 4H candle; a 3rd is "over limit".
-- (CR-163, his version) every strategy+side with a positive fair forward record can send, whatever its status
--   (live, paper, standby or off): last 180 days, 15+ graded trades, avg > 0, cumulative > 0, both halves > 0.
--   It still has to pass the A+ check (tested record 0.35R+ over 29+, or a forward record that good; trend; flow; learned blocks).
-- "Only the best": within his limits the highest-rated setups get PLACE LIMIT; beyond them a setup is only sent if it
--   outranks one of his resting orders (BETTER …). Everything else is re-checked every run and stays quiet.
create or replace function public.mb_is_loss(p_pnl numeric, p_risk numeric) returns boolean language sql immutable as $$
  select coalesce(p_pnl, 0) <= -0.25 * coalesce(nullif(p_risk, 0), 60) $$;

create or replace function public.mb_strategy_positive(p_key text, p_side text)
 returns boolean language sql stable security definer set search_path to 'public' as $$
  with f as (select r_net, ntile(2) over (order by signal_at) h from prop_signals
              where strategy_key = p_key and side = p_side and not is_backtest and r_net is not null and signal_at > now() - interval '180 days')
  select coalesce((select count(*) >= 15 and avg(r_net) > 0 and sum(r_net) > 0
                          and coalesce(avg(r_net) filter (where h = 1), 0) > 0 and coalesce(avg(r_net) filter (where h = 2), 0) > 0 from f), false) $$;

create or replace function public.mb_strategy_eligible(p_key text, p_side text)
 returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select (g.status = 'live' and mb_gate_side_ok(p_key, p_side)) or (g.strategy_key <> 'my_plans' and mb_strategy_positive(p_key, p_side))
                     from prop_strategies g where g.strategy_key = p_key), false) $$;
revoke all on function public.mb_strategy_positive(text, text), public.mb_strategy_eligible(text, text) from public, anon, authenticated;

do $$
declare v_def text; v_new text;
begin
  -- CR-155
  v_def := pg_get_functiondef('public.mb_prop_plan_state(text)'::regprocedure);
  v_new := replace(v_def, 't.realized_pnl < 0', 'mb_is_loss(t.realized_pnl, t.risk_dollars)');
  if v_new <> v_def then execute v_new; end if;
  v_def := pg_get_functiondef('public.mb_aplus_locks(text)'::regprocedure);
  v_new := replace(v_def, $o$status = 'closed' and realized_pnl < 0$o$, $n$status = 'closed' and mb_is_loss(realized_pnl, risk_dollars)$n$);
  if v_new <> v_def then execute v_new; end if;

  -- A+ check: "not live" → "not live and no positive forward record"; a forward record of 0.35R+ over 29+ also qualifies
  v_def := pg_get_functiondef('public.mb_aplus(text,text,text)'::regprocedure);
  v_new := replace(v_def, $o$if g.status <> 'live' then v_why := v_why || format('%s is not live', p_strategy); end if;$o$,
    $n$if not mb_strategy_eligible(p_strategy, p_side) then v_why := v_why || format('%s is not live and has no positive forward record on %s', p_strategy, p_side); end if;$n$);
  v_new := replace(v_new, $o$elsif v_rule.action is distinct from 'allow' and (coalesce(g.bt_avg_r, -1) < c.min_edge or coalesce(g.bt_n, 0) < c.min_n) then$o$,
    $n$elsif v_rule.action is distinct from 'allow' and (coalesce(g.bt_avg_r, -1) < c.min_edge or coalesce(g.bt_n, 0) < c.min_n)
        and not coalesce((select count(q.r_net) >= c.min_n and avg(q.r_net) >= c.min_edge from prop_signals q where q.strategy_key = p_strategy and q.side = p_side and not q.is_backtest and q.r_net is not null and q.signal_at > now() - interval '180 days'), false) then$n$);
  if v_new = v_def or v_new like '%is not live'')%' then raise exception 'patch failed: mb_aplus'; end if;
  execute v_new;

  -- desk: eligibility, correlation cap, over-limit only when better
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$and p.status = 'pending' and g.status = 'live' and mb_gate_side_ok(p.strategy_key, p.side) and p.valid_until$o$,
                          $n$and p.status = 'pending' and mb_strategy_eligible(p.strategy_key, p.side) and p.valid_until$n$);
  v_new := replace(v_new, $o$    elsif v_active >= 3 then
      v_over := format('%s orders already working (your limit is 3 at once)', v_active);
    end if;$o$, $n$    elsif v_active >= 3 then
      v_over := format('%s orders already working (your limit is 3 at once)', v_active);
    elsif (select count(*) from prop_orders po3 join prop_signals ps3 on ps3.signal_id = po3.signal_id
            where po3.status in ('active', 'filled') and po3.side = s.side and ps3.bar_ts = s.bar_ts) >= 2 then
      v_over := 'already 2 orders on the same side from this 4H candle (correlation cap: they tend to stop out together)';
    end if;$n$);
  v_new := replace(v_new, $o$      into v_rank, v_of, v_beat from inplay;
    if v_over is null then$o$, $n$      into v_rank, v_of, v_beat from inplay;
    -- only the best: over his limits, a setup is sent only when it outranks one of his resting orders
    continue when v_over is not null and v_beat is null;
    if v_over is null then$n$);
  if (v_new like '%g.status = ''live'' and mb_gate_side_ok(p.strategy_key%') or v_new not like '%correlation cap%' or v_new not like '%continue when v_over is not null and v_beat is null%' then
    raise exception 'patch failed: desk';
  end if;
  execute v_new;
end $$;

-- Only the best, and only when it matters: a setup is sent once price is within 3% of its limit (re-checked every run).
-- Without this, 5-day ladder limits 6-10% away (ETH 1489.61, APT 0.3435, SEI 0.0316) would take all 3 slots for days.
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$    continue when v_px.c is null or (s.side = 'short' and (v_px.c >= s.entry or v_px.c <= v_tp)) or (s.side = 'long' and (v_px.c <= s.entry or v_px.c >= v_tp));
    select x into z from jsonb_array_elements(mb_ps_sizing($o$, $n$    continue when v_px.c is null or (s.side = 'short' and (v_px.c >= s.entry or v_px.c <= v_tp)) or (s.side = 'long' and (v_px.c <= s.entry or v_px.c >= v_tp));
    continue when abs(s.entry - v_px.c) / s.entry > 0.03;  -- wait until price is within 3% of the limit
    select x into z from jsonb_array_elements(mb_ps_sizing($n$);
  if v_new = v_def then raise exception 'patch failed: 3pct'; end if;
  execute v_new;
end $$;
