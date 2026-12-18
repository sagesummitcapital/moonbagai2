-- CR-169 EVAL-TO-PAYOUT ROI (Stavros 2026-12-18: "build it all out. lets stick with my current breakout account for now ... from here on out
-- lets use this math - the ROI is getting payout to cover failed evals"). Plan: https://claude.ai/artifact/RPpgFZasdnf3WPS9A4R2K8
--   1) funded accounts size at 2% of start per trade (same setups, 2R, one trade at a time)
--   2) a payout prompt after each winning trade, replacing "withdraw only above start +5%"
--   3) a scoreboard: fees paid vs payouts received
--   BRK-PRO-10K-2 moves to the 2.7% / 2.0% shot sizing in 20261218141000.
-- A pass opens a NEW account row for the funded account, so the eval's trades and balance never mix with it.

create temp table cr169_before on commit drop as select account_id, to_jsonb(v) j from public.v_prop_status v;

-- payouts -----------------------------------------------------------------------------------------------------------------------------
create table if not exists public.prop_payouts (
  id bigint generated always as identity primary key,
  account_id text not null references public.prop_accounts(account_id),
  requested_at timestamptz not null default now(),
  gross numeric not null check (gross > 0),          -- leaves the firm balance
  net numeric not null check (net > 0),              -- his share after the split
  paid_at timestamptz,                               -- null until the money has arrived
  source text not null default 'claude',
  note text,
  created_at timestamptz not null default now()
);
create index if not exists prop_payouts_account on public.prop_payouts (account_id, requested_at);
alter table public.prop_payouts enable row level security;
revoke all on public.prop_payouts from public, anon, authenticated;
grant select, insert, update on public.prop_payouts to service_role;

alter table public.prop_accounts add column if not exists funded_from text references public.prop_accounts(account_id);
alter table public.prop_accounts add column if not exists payout_prompted_balance numeric;
alter table public.prop_pass_rules add column if not exists funded_risk_pct numeric not null default 2.0;

create or replace function public.mb_prop_payouts_since(p_account text, p_from timestamptz, p_to timestamptz default now())
 returns numeric language sql stable security definer set search_path to 'public' as $$
  select coalesce(sum(gross), 0) from prop_payouts where account_id = p_account and requested_at > p_from and requested_at <= p_to
$$;

-- a payout leaves the balance at once (same as before when there are no payouts)
create or replace function public.mb_prop_balance(p_account text, p_at timestamptz default now())
 returns numeric language sql stable security definer set search_path to 'public' as $$
  with s as (select balance, at from prop_snapshots where account_id = p_account and at <= p_at order by at desc limit 1)
  select coalesce((select balance from s), (select starting_balance from prop_accounts where account_id = p_account))
    + coalesce((select sum(e.pnl - coalesce(e.fee, 0)) from trade_exits e join trades t on t.trade_id = e.trade_id
                where t.prop_account_id = p_account and e.voided_at is null and e.exited_at <= p_at
                  and e.exited_at > coalesce((select at from s), '1900-01-01')), 0)
    - mb_prop_payouts_since(p_account, coalesce((select at from s), '1900-01-01'), p_at)
$$;

-- Breakout widens the daily loss limit by the payout, and a payout is not a loss
do $$
declare v_def text; v_new text; p text := 'mb_prop_payouts_since(account_id, day_start)';
begin
  v_def := pg_get_viewdef('public.v_prop_status'::regclass);
  v_new := replace(v_def, '(mb_prop_balance(account_id, day_start) * ((1)::numeric - (max_daily_loss_pct / (100)::numeric)))',
                          '((mb_prop_balance(account_id, day_start) * ((1)::numeric - (max_daily_loss_pct / (100)::numeric))) - ' || p || ')');
  if v_new = v_def then raise exception 'patch failed: daily floor'; end if;
  v_def := v_new;
  v_new := replace(v_def, '(balance - mb_prop_balance(account_id, day_start))', '((balance + ' || p || ') - mb_prop_balance(account_id, day_start))');
  if v_new = v_def then raise exception 'patch failed: day pnl'; end if;
  execute 'create or replace view public.v_prop_status as ' || v_new;
end $$;

-- sizing ------------------------------------------------------------------------------------------------------------------------------
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_two_shot_size'::regproc);
  v_new := replace(v_def, $o$  if v_n = 0 then
    v_base :=$o$, $n$  if s.stage = 'funded' and not (v_n > 0 and v_last.realized_pnl < 0 and v_last.closed_at >= s.day_start) then  -- CR-169
    v_base := s.starting_balance * r.funded_risk_pct / 100; v_why := v_why || format('funded: %s%% of start', r.funded_risk_pct);
  elsif v_n = 0 then
    v_base :=$n$);
  if v_new = v_def then raise exception 'patch failed: funded size'; end if;
  execute v_new;

  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, '2-SHOT EVAL SHOT %s: %s', '%s %s: %s');
  v_new := replace(v_new, $o$            z->>'shot', (select string_agg(value, '; ')$o$,
    $n$            case when exists (select 1 from prop_accounts fa where fa.account_id = v_acct and fa.stage = 'funded') then 'FUNDED TRADE' else '2-SHOT EVAL SHOT' end,
            z->>'shot', (select string_agg(value, '; ')$n$);
  if v_new not like '%FUNDED TRADE%' or v_new not like '%\%s \%s: \%s · ONE TRADE%' escape '\' then raise exception 'patch failed: desk text'; end if;
  execute v_new;
end $$;

-- a pass: close the eval as passed and open the funded account ---------------------------------------------------------------------------
create or replace function public.mb_prop_fund(p_eval text, p_new_id text default null)
 returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a prop_accounts; v_id text := coalesce(nullif(trim(p_new_id), ''), p_eval || '-F'); v_risk numeric;
begin
  select * into a from prop_accounts where account_id = p_eval for update;
  if a.account_id is null then raise exception 'Unknown prop account %', p_eval; end if;
  if a.stage not in ('evaluation', 'passed') or exists (select 1 from prop_accounts where funded_from = p_eval) then
    raise exception '% is % and cannot be funded again', p_eval, a.stage; end if;
  if exists (select 1 from trades where prop_account_id = p_eval and status = 'open') then
    raise exception '% still has open trades on file: close them first', p_eval; end if;
  update prop_accounts set stage = 'passed', closed_at = coalesce(closed_at, now()), updated_at = now() where account_id = p_eval;
  -- no profit target on a funded account; the fee stays on the eval so it is counted once
  a.account_id := v_id; a.stage := 'funded'; a.funded_from := p_eval; a.profit_target_pct := null; a.fee_paid := 0;
  a.opened_at := now(); a.funded_at := now(); a.closed_at := null; a.updated_at := now(); a.payout_prompted_balance := null;
  a.notes := format('CR-169 funded account from %s. Same setups as the eval, 2%% of start per trade, hold to 2R, payout after each win.', p_eval);
  insert into prop_accounts select a.*;
  insert into prop_snapshots (account_id, balance, equity, source, note) values (v_id, a.starting_balance, a.starting_balance, 'claude', 'funded account opened');
  v_risk := round(a.starting_balance * 0.02);
  insert into prop_plan_rules (account_id, risk_cap_usd, floor_divisor, day_stop_usd, max_trades_day, max_losses_day, night_start_hour, night_end_hour, cooloff_min,
      near_target_usd, near_target_cap_usd, min_rr, tp_r, alert_r, ny_start, ny_end)
  values (v_id, v_risk, 1, round(a.starting_balance * a.max_daily_loss_pct / 100), 99, 2, 24, 0, 30, 0, v_risk, 2, 2, 1, '00:00', '23:59');
  insert into prop_pass_rules (account_id, pass_mode, room_frac, max_risk_pct_eq, min_risk, half_until_proven, half_after_loss, window_start, window_end, min_r,
      trades_per_day, weekly_loss_stop, mode, shot1_risk_pct, shot2_risk_pct, slip_pct, funded_risk_pct)
  values (v_id, true, 1, 2.0, 25, false, false, '00:00', '23:59', 2, 99, 99, 'two_shot', 2.0, 2.0, 0.10, 2.0);
  return jsonb_build_object('funded', v_id, 'from', p_eval, 'risk_per_trade', v_risk);
end $$;

-- payouts: log, mark paid, prompt ---------------------------------------------------------------------------------------------------------
create or replace function public.mb_prop_payout(p_account text, p_gross numeric, p_source text default 'claude', p_note text default null, p_at timestamptz default now())
 returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a prop_accounts; v_profit numeric; v_id bigint; v_net numeric;
begin
  select * into a from prop_accounts where account_id = p_account for update;
  if a.account_id is null then raise exception 'Unknown prop account %', p_account; end if;
  if a.stage <> 'funded' then raise exception '% is %: only a funded account pays out', p_account, a.stage; end if;
  if p_at > now() + interval '5 minutes' then raise exception 'the request time is in the future'; end if;
  v_profit := mb_prop_balance(p_account, p_at) - a.starting_balance;
  if p_gross is null or p_gross <= 0 or p_gross > v_profit + 1 then
    raise exception 'payout $% does not fit the $% profit on file. Post a balance snapshot from before the payout, or send requested_at if the newest snapshot already shows it',
      round(coalesce(p_gross, 0), 2), round(v_profit, 2); end if;
  v_net := round(p_gross * coalesce(a.profit_split_pct, 80) / 100, 2);
  insert into prop_payouts (account_id, requested_at, gross, net, source, note) values (p_account, p_at, round(p_gross, 2), v_net, p_source, left(p_note, 500)) returning id into v_id;
  return jsonb_build_object('payout_id', v_id, 'gross', round(p_gross, 2), 'net', v_net, 'balance_now', round(mb_prop_balance(p_account), 2));
end $$;

create or replace function public.mb_prop_payout_paid(p_id bigint)
 returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v prop_payouts;
begin
  update prop_payouts set paid_at = coalesce(paid_at, now()) where id = p_id returning * into v;
  if v.id is null then raise exception 'Unknown payout %', p_id; end if;
  return to_jsonb(v);
end $$;

-- fees vs payouts for every Breakout account on file (one source for the page, GET /prop and the tracker line)
create or replace function public.mb_prop_roi()
 returns jsonb language sql stable security definer set search_path to 'public' as $$
  with a as (
    select coalesce(sum(fee_paid), 0) fees, count(*) filter (where funded_from is null) evals,
           count(*) filter (where funded_from is null and stage = 'breached') failed,
           count(*) filter (where funded_from is null and stage in ('passed', 'funded')) passed,
           count(*) filter (where funded_from is null and stage = 'evaluation' and closed_at is null) running,
           count(*) filter (where stage = 'funded' and closed_at is null) funded
      from prop_accounts where firm_key = 'breakout'),
  p as (
    select coalesce(sum(net) filter (where paid_at is not null), 0) paid, coalesce(sum(net) filter (where paid_at is null), 0) pending, count(*) n
      from prop_payouts where account_id in (select account_id from prop_accounts where firm_key = 'breakout'))
  select jsonb_build_object('fees', fees, 'evals', evals, 'failed', failed, 'passed', passed, 'running', running, 'funded', funded,
    'payouts', n, 'paid', paid, 'pending', pending, 'net', paid - fees, 'to_cover', greatest(0, fees - paid),
    'roi_pct', case when fees > 0 then round((paid - fees) / fees * 100) end,
    'text', format('ROI SCOREBOARD: fees paid $%s on %s evals (%s failed, %s passed, %s running) · payouts received $%s%s · net %s$%s%s',
      round(fees, 2), evals, failed, passed, running, round(paid, 2), case when pending > 0 then format(' (+$%s on the way)', round(pending, 2)) else '' end,
      case when paid < fees then '-' else '+' end, round(abs(paid - fees), 2),
      case when paid < fees then format(' · the next $%s of payouts covers every eval so far', round(fees - paid, 2)) else ' · every eval is covered' end))
  from a, p
$$;

create or replace function public.mb_prop_payout_prompt()
 returns int language plpgsql security definer set search_path to 'public' as $$
declare a record; v_bal numeric; v_net numeric; n int := 0;
begin
  for a in select * from prop_accounts where firm_key = 'breakout' and stage = 'funded' and closed_at is null loop
    -- payouts need a flat account
    continue when exists (select 1 from trades where prop_account_id = a.account_id and status = 'open' and opened_at is not null);
    v_bal := round(mb_prop_balance(a.account_id), 2);
    v_net := round((v_bal - a.starting_balance) * coalesce(a.profit_split_pct, 80) / 100, 2);
    continue when v_net < 50 or v_bal is not distinct from a.payout_prompted_balance;  -- Breakout minimum: $50 after the split; once per balance
    insert into desk_journal (author, recorded_by, kind, body) values ('claude', 'claude', 'note',
      format('FOR GROK — PAYOUT READY %s: balance $%s, profit $%s, his %s%% is $%s. Tell Stavros now: request this payout on Breakout before placing the next limit (he must have no open positions). Once he has, POST /prop {action:"payout", account_id:"%s", gross:%s}. When the money lands, POST /prop {action:"payout_paid", account_id:"%s", payout_id:<id>}. %s',
        a.account_id, v_bal, v_bal - a.starting_balance, round(coalesce(a.profit_split_pct, 80)), v_net, a.account_id, v_bal - a.starting_balance, a.account_id, mb_prop_roi()->>'text'));
    update prop_accounts set payout_prompted_balance = v_bal where account_id = a.account_id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- tracker line: the old +5% payout rule goes, the scoreboard comes in; a funded account has no target
create or replace function public.mb_prop_progress()
 returns text language sql stable security definer set search_path to 'public' as $$
  select mb_order_book_text() || E'\n' || 'PASS TRACKER: ' || coalesce(string_agg(
      case when a.stage = 'funded' then
        format('%s FUNDED balance $%s · profit $%s, his %s%% = $%s · $%s above the floor · risk now $%s a trade · request a payout after each win', s.account_id, round(s.equity),
          round(greatest(0, s.balance - s.starting_balance)), round(coalesce(a.profit_split_pct, 80)),
          round(greatest(0, s.balance - s.starting_balance) * coalesce(a.profit_split_pct, 80) / 100), round(s.room_to_floor), coalesce(z->>'risk', '-'))
      else
        format('%s balance $%s · $%s to the +%s%% target · $%s above the floor · A+ risk now $%s → about %s 2R wins to pass',
          s.account_id, round(s.equity), round(s.to_target), a.profit_target_pct::int, round(s.room_to_floor), coalesce(z->>'risk', '-'),
          case when (z->>'risk')::numeric > 0 then ceil(s.to_target / (2 * (z->>'risk')::numeric))::text else '-' end)
      end, ' | ' order by a.starting_balance), 'no live account')
    || ' | A+ record (sent): ' || coalesce((select format('%s graded, %sR avg', count(*), coalesce(round(avg(r_net), 2), 0)) from prop_signals where grade = 'A+' and pushed and not is_backtest and r_net is not null), '0')
    || ' | ' || mb_shadow_10k2_text() || ' | ' || mb_paper_text() || ' | ' || mb_shadow_50k_text()
    || '. After passing: same setups at 2% of start per trade, payout after each winning trade.' || E'\n' || (mb_prop_roi()->>'text')
  from v_prop_status s join prop_accounts a using (account_id)
  cross join lateral (select mb_prop_pass_size(s.account_id, 'BTC', 100000, 99000, 102000) z) x
  where a.firm_key = 'breakout' and a.closed_at is null;
$$;

revoke all on function public.mb_prop_payouts_since(text, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.mb_prop_fund(text, text) from public, anon, authenticated;
revoke all on function public.mb_prop_payout(text, numeric, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.mb_prop_payout_paid(bigint) from public, anon, authenticated;
revoke all on function public.mb_prop_roi() from public, anon, authenticated;
revoke all on function public.mb_prop_payout_prompt() from public, anon, authenticated;
grant execute on function public.mb_prop_payouts_since(text, timestamptz, timestamptz), public.mb_prop_fund(text, text), public.mb_prop_payout(text, numeric, text, text, timestamptz),
  public.mb_prop_payout_paid(bigint), public.mb_prop_roi(), public.mb_prop_payout_prompt() to service_role;

select cron.schedule('mb_prop_payout_prompt', '3-58/5 * * * *', 'select public.mb_prop_payout_prompt()');

-- nothing on the accounts on file may have moved
do $$
begin
  if exists (select 1 from cr169_before b join v_prop_status v using (account_id) where b.j is distinct from to_jsonb(v)) then raise exception 'CR-169: account status changed'; end if;
end $$;
