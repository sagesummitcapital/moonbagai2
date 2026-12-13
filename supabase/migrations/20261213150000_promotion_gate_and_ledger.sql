-- Promotion gate, validation status, real-money approval, portfolio context and an append-only experiment ledger
-- (2026-12-13, from the external review; each finding was checked against the live database first).
--
-- Stavros 2026-12-13: "i dont want to have to manually approve - use best judgement". So promotion is automatic,
-- but only on strict forward evidence; demotion stays automatic. Real money also needs risk_config.auto_execute (his switch).
--
-- What it fixes:
--  1. mb_ps_tune promoted paper -> live on a re-test pass alone; a strategy with ZERO forward trades passed
--     ("not (n >= 20 and ucb < 0)" is true when n = 0). Now paper -> live is automatic only on forward evidence
--     (30+ days, 20+ forward trades, positive after costs, drawdown cap, 4-year re-test pass).
--  2. Operating status (prop_strategies.status: live / paper / off) is kept apart from evidence
--     (prop_strategies.validation: research / backtest_pass / validated / failed). Public pages get a positive-only
--     `validated` flag; nothing says "unproven".
--  3. Real money: v_exec_queue only lists strategies with exec_approved = true, which mb_ps_tune keeps equal to
--     (live AND validated). A live strategy without forward evidence still sends its calls but never trades real money.
--  4. Experiments: lab_rt_run no longer deletes/overwrites a run (scratch keys 'tmp:...' still can), trials and
--     signals cannot be deleted or have their rules edited, every gate verdict is appended to lab_rt_verdicts,
--     the variant count is the family's real trial count (the caller can only raise it), the out-of-sample cutoff
--     is fixed per family on first use, and a missing random baseline FAILS the gate instead of skipping the check.
--  5. exec_orders.status allowed 'cancelled' / 'closed_out' (the bridge writes both; the check rejected them, so
--     stale live limits were retried every run).
--  6. Execution objects (exec_orders, v_exec_queue, v_exec_cancel, mb_exec_context) are now defined in a migration.

------------------------------------------------------------------------------------------------------------
-- A. Promotion rules (one row, owner-editable)
create table if not exists public.promotion_rules (
  id int primary key default 1 check (id = 1),
  min_fwd_days int not null default 30,          -- days since the first forward signal
  min_fwd_trades int not null default 20,        -- completed forward trades (r_net not null)
  min_fwd_avg_r numeric not null default 0.05,   -- average R per trade after costs
  max_fwd_dd_r numeric not null default 10,      -- worst peak-to-trough on the forward record, in R
  updated_at timestamptz not null default now());
insert into public.promotion_rules (id) values (1) on conflict do nothing;
alter table public.promotion_rules enable row level security;

alter table public.prop_strategies
  add column if not exists validation text not null default 'research',
  add column if not exists validation_at timestamptz,
    add column if not exists exec_approved boolean not null default false,
  add column if not exists exec_approved_at timestamptz,
  add column if not exists exec_approved_by text;
do $$ begin
  alter table public.prop_strategies add constraint prop_strategies_validation_check
    check (validation in ('research', 'backtest_pass', 'validated', 'failed'));
exception when duplicate_object then null; end $$;

-- Pure evidence check (r values in time order). Unit-tested in supabase/tests/promotion_test.sql.
create or replace function public.mb_ps_evidence_calc(p_r numeric[], p_first timestamptz, p_rt text, p_now timestamptz default now())
returns jsonb language plpgsql stable set search_path to 'public' as $$
declare ru promotion_rules; n int := coalesce(array_length(p_r, 1), 0); i int; cum numeric := 0; peak numeric := 0; dd numeric := 0;
  tot numeric := 0; avg_r numeric; days numeric; reasons text[] := '{}';
begin
  select * into ru from promotion_rules where id = 1;
  if ru.id is null then ru := row(1, 30, 20, 0.05, 10, now())::promotion_rules; end if;
  for i in 1 .. n loop
    cum := cum + p_r[i]; tot := tot + p_r[i];
    peak := greatest(peak, cum); dd := greatest(dd, peak - cum);
  end loop;
  avg_r := case when n > 0 then tot / n end;
  days := case when p_first is not null then extract(epoch from p_now - p_first) / 86400 end;
  if coalesce(p_rt, '') <> 'pass' then reasons := reasons || format('4-year re-test is %s (needs pass)', coalesce(p_rt, 'not run')); end if;
  if coalesce(days, 0) < ru.min_fwd_days then reasons := reasons || format('%s days of forward paper (needs %s)', floor(coalesce(days, 0)), ru.min_fwd_days); end if;
  if n < ru.min_fwd_trades then reasons := reasons || format('%s completed forward trades (needs %s)', n, ru.min_fwd_trades); end if;
  if n > 0 and avg_r < ru.min_fwd_avg_r then reasons := reasons || format('forward average %sR after costs (needs %sR)', round(avg_r, 3), ru.min_fwd_avg_r); end if;
  if n = 0 then reasons := reasons || 'no forward record yet'::text; end if;
  if dd > ru.max_fwd_dd_r then reasons := reasons || format('forward drawdown %sR (max %sR)', round(dd, 2), ru.max_fwd_dd_r); end if;
  return jsonb_build_object('meets', cardinality(reasons) = 0, 'reasons', to_jsonb(reasons), 'n', n, 'avg_r', round(avg_r, 3),
    'total_r', round(tot, 2), 'max_dd_r', round(dd, 2), 'days', floor(coalesce(days, 0)), 'rt_verdict', p_rt);
end $$;

create or replace function public.mb_ps_evidence(p_key text)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select mb_ps_evidence_calc(
    (select array_agg(r_net order by signal_at) from prop_signals where strategy_key = p_key and not is_backtest and r_net is not null),
    (select min(signal_at) from prop_signals where strategy_key = p_key and not is_backtest),
    (select rt_verdict from prop_strategies where strategy_key = p_key));
$$;

create or replace function public.mb_ps_validation(p_key text)
returns text language sql stable security definer set search_path to 'public' as $$
  select case
    when g.status = 'off' or g.rt_verdict = 'fail' then 'failed'
    when g.rt_verdict = 'pass' and (mb_ps_evidence(g.strategy_key) ->> 'meets')::boolean then 'validated'
    when g.rt_verdict = 'pass' then 'backtest_pass'
    else 'research' end
  from prop_strategies g where g.strategy_key = p_key;
$$;

-- Tuning: promotions and demotions are automatic; promotion needs the full forward evidence.
create or replace function public.mb_ps_tune()
 returns jsonb language plpgsql set search_path to 'public'
as $function$
declare s record; v_new text; v_why text; f record; v_ucb numeric; v_changes jsonb := '[]'::jsonb; ev jsonb; v_val text;
begin
  perform mb_ps_stats();
  for s in select * from prop_strategies where status <> 'off' and strategy_key <> 'my_plans' loop
    select count(r_net) n, avg(r_net) m, stddev_samp(r_net) sd, coalesce(sum(r_net), 0) tot into f
      from prop_signals where strategy_key = s.strategy_key and not is_backtest and r_net is not null and signal_at > now() - interval '180 days';
    v_ucb := case when f.n >= 2 then f.m + 1.645 * f.sd / sqrt(f.n::numeric) end;
    v_new := s.status; v_why := null;
    if s.lab_only then v_new := 'paper'; v_why := 'lab only (never pushed)';
    elsif s.status = 'live' and f.n >= 20 and v_ucb < 0 then
      v_new := 'paper'; v_why := format('forward record clearly negative: %s trades, %sR avg (95%% upper bound %sR)', f.n, round(f.m, 3), round(v_ucb, 3));
    elsif s.status = 'live' and f.tot <= -20 then
      v_new := 'paper'; v_why := format('safety brake: forward trades down %sR in total', round(f.tot, 2));
    elsif s.status = 'paper' and f.n >= 40 and v_ucb < 0 and coalesce(s.rt_verdict, '') <> 'pass' then
      v_new := 'off'; v_why := format('retired: %s forward trades, %sR avg, clearly negative, no re-test pass', f.n, round(f.m, 3));
    elsif s.status = 'paper' then
      ev := mb_ps_evidence(s.strategy_key);
      if (ev ->> 'meets')::boolean then
        v_new := 'live';
        v_why := format('forward evidence: %s trades over %s days, %sR avg after costs, drawdown %sR, 4-year re-test pass',
          ev ->> 'n', ev ->> 'days', ev ->> 'avg_r', ev ->> 'max_dd_r');
      end if;
    end if;
    if v_new is distinct from s.status then
      update prop_strategies set status = v_new, status_reason = v_why, updated_at = now(),
        exec_approved = case when v_new <> 'live' then false else exec_approved end
       where strategy_key = s.strategy_key;
      v_changes := v_changes || jsonb_build_object('strategy', s.strategy_key, 'from', s.status, 'to', v_new, 'why', v_why);
      if not s.lab_only or s.status = 'live' then
        insert into strategy_changes (book, change, reason, applied_to, status) values ('prop',
          format('Gate auto: %s %s → %s', s.name, s.status, v_new), coalesce(v_why, ''), 'live', 'adopted');
        insert into desk_journal (author, recorded_by, kind, body) values ('claude', 'claude', 'note',
          format('FOR GROK — PROP ENGINE: "%s" moved %s → %s (%s). %s', s.name, s.status, v_new, v_why,
            case when v_new = 'live' then 'Its trades now come to you as PROP TRADE notes; relay them to Stavros.' else 'Its trades are still tracked, but no longer sent to Stavros.' end));
      end if;
    end if;
  end loop;
  -- evidence status, kept apart from operating status
  -- real-money eligibility follows the evidence: live AND validated (the global switch is risk_config.auto_execute)
  for s in select strategy_key, validation, status, exec_approved from prop_strategies loop
    v_val := mb_ps_validation(s.strategy_key);
    if v_val is distinct from s.validation or (s.status = 'live' and v_val = 'validated') is distinct from s.exec_approved then
      update prop_strategies set validation = v_val,
        validation_at = case when v_val is distinct from s.validation then now() else validation_at end,
        exec_approved = (s.status = 'live' and v_val = 'validated'),
        exec_approved_at = case when (s.status = 'live' and v_val = 'validated') is distinct from s.exec_approved then now() else exec_approved_at end,
        exec_approved_by = case when (s.status = 'live' and v_val = 'validated') is distinct from s.exec_approved then 'auto: evidence' else exec_approved_by end
       where strategy_key = s.strategy_key;
    end if;
  end loop;
  return v_changes;
end $function$;

update public.prop_strategies set validation = public.mb_ps_validation(strategy_key), validation_at = now();

-- Public: positive-only flag (no "unproven" wording anywhere).
create or replace function public.pub_strategy_public(p text)
 returns jsonb language sql stable set search_path to 'public'
as $function$
  select jsonb_build_object('key', s.strategy_key, 'name', s.public_name, 'summary', s.summary, 'detail', s.detail,
           'family', s.family, 'timeframe', s.timeframe, 'markets', s.markets, 'direction', s.direction, 'typical_hold', s.typical_hold,
           'validated', coalesce(g.validation = 'validated', false))
    from strategy_public s
    left join prop_strategies g on g.strategy_key = s.strategy_key
   where s.show and (s.strategy_key = p or s.match_label = p or g.name = p)
   limit 1;
$function$;

------------------------------------------------------------------------------------------------------------
-- B. Execution objects (were only in the live database)
create table if not exists public.exec_orders (
  signal_id text primary key references public.prop_signals(signal_id),
  mode text not null check (mode in ('paper', 'live')),
  status text not null default 'sending',
  coin text not null, side text not null, inst_id text,
  entry numeric, stop numeric, tp numeric, equity numeric, risk_pct numeric, risk_usd numeric, contracts numeric, leverage integer,
  blofin_order_id text, reason text, response jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.exec_orders enable row level security;
alter table public.exec_orders drop constraint if exists exec_orders_status_check;
alter table public.exec_orders add constraint exec_orders_status_check
  check (status in ('sending', 'placed', 'paper', 'skipped', 'error', 'cancelled', 'closed_out'));

create or replace view public.v_exec_cancel as
 select e.signal_id, e.coin, e.inst_id, e.blofin_order_id, p.status as signal_status, p.valid_until
   from exec_orders e join prop_signals p using (signal_id)
  where e.mode = 'live' and e.status = 'placed' and e.blofin_order_id is not null
    and (p.status in ('expired', 'ran_away') or (p.status = 'pending' and p.valid_until < now()));

-- Same as before plus: the strategy must be eligible for real money (g.exec_approved = live AND validated, kept by mb_ps_tune).
create or replace view public.v_exec_queue as
 with busy as (
   select (select count(distinct symbol) from trades where venue = 'blofin' and status = 'open')
        + (select count(*) from exec_orders e join prop_signals p using (signal_id)
            where e.mode = 'live' and e.status = 'placed' and p.status in ('pending', 'filled')
              and not exists (select 1 from trades t where t.venue = 'blofin' and t.status = 'open' and t.symbol = e.coin)) as n
 ), q as (
   select p.signal_id, p.strategy_key, p.coin, p.side, p.entry, p.stop, p.tp, p.valid_until, p.flow, g.name as strategy_name,
          abs(p.entry - coalesce((select c.c from candles c where c.asset = p.coin and c.tf = '15m' order by c.ts desc limit 1), p.entry)) / p.entry as dist
     from prop_signals p join prop_strategies g using (strategy_key)
    where coalesce((select rc.auto_execute from risk_config rc where rc.venue = 'blofin'), false)
      and g.status = 'live' and g.exec_approved and not g.lab_only and p.strategy_key <> 'my_plans' and not p.is_backtest and p.pushed
      and p.status = 'pending' and p.valid_until > now()
      and not exists (select 1 from exec_orders e where e.signal_id = p.signal_id
                        and not (e.status = 'error' and e.reason ~* '(brokerid|passphrase|signature|api.?key|permission)'))
 ), r as (
   select q.*, row_number() over (partition by q.coin order by q.dist, q.signal_id) as coin_rn from q
 )
 select signal_id, strategy_key, coin, side, entry, stop, tp, valid_until, flow, strategy_name
   from (select r.*, row_number() over (order by r.dist, r.signal_id) as rn from r where r.coin_rn = 1) z
  where rn <= greatest(0::bigint, coalesce((select max_open_positions from risk_config where venue = 'blofin'), 2) - (select n from busy));

-- Context for the bridge: adds the 30-day equity peak (drawdown halt) and open trades per side (same-side cap).
create or replace function public.mb_exec_context()
 returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  with live_pending as (
    select e.coin, e.side from exec_orders e left join prop_signals p using (signal_id)
     where e.mode = 'live' and e.status = 'placed' and (coalesce(p.status, 'pending') in ('pending','filled') or e.created_at > now() - interval '1 day')
  ), open_t as (
    select distinct symbol, direction from trades where venue = 'blofin' and status = 'open'
  ), book as (
    select symbol coin, direction side from open_t
    union select coin, side from live_pending where coin not in (select symbol from open_t)
  )
  select jsonb_build_object(
    'equity', (select equity from account_snapshots where venue = 'blofin' order by reported_at desc limit 1),
    'equity_at', (select reported_at from account_snapshots where venue = 'blofin' order by reported_at desc limit 1),
    'peak_equity_30d', (select max(equity) from account_snapshots where venue = 'blofin' and reported_at > now() - interval '30 days'),
    'day_pnl', (select coalesce(sum(realized_pnl), 0) from trades where venue = 'blofin' and closed_at >= date_trunc('day', now() at time zone 'America/Phoenix') at time zone 'America/Phoenix'),
    'day_losses', (select count(*) from trades where venue = 'blofin' and realized_pnl < 0 and closed_at >= date_trunc('day', now() at time zone 'America/Phoenix') at time zone 'America/Phoenix'),
    'open_coins', (select coalesce(jsonb_agg(distinct symbol), '[]'::jsonb) from open_t),
    'open_sides', jsonb_build_object('long', (select count(*) from book where side = 'long'), 'short', (select count(*) from book where side = 'short')),
    'open_risk_usd', (select coalesce(sum(risk_dollars), 0) from trades where venue = 'blofin' and status = 'open')
                   + (select coalesce(sum(e.risk_usd), 0) from exec_orders e join prop_signals p using (signal_id) where e.mode = 'live' and e.status = 'placed' and p.status = 'pending'),
    'pending_live_coins', (select coalesce(jsonb_agg(distinct coin), '[]'::jsonb) from live_pending));
$function$;

------------------------------------------------------------------------------------------------------------
-- C. Append-only experiment ledger
alter table public.lab_rt_trials
  add column if not exists hypothesis text,
  add column if not exists rationale text,
  add column if not exists source text,
  add column if not exists dataset text,
  add column if not exists agent text,
  add column if not exists fees_model text default 'lab_rt_sim maker/taker + slippage',
  add column if not exists related_trials int;

create table if not exists public.lab_rt_verdicts (
  id bigserial primary key, run_key text not null references public.lab_rt_trials(run_key), baseline_key text,
  oos_before timestamptz, trials_used int, verdict jsonb not null, at timestamptz not null default now());
alter table public.lab_rt_verdicts enable row level security;

create table if not exists public.lab_oos_registry (
  family text primary key, oos_before timestamptz not null, set_at timestamptz not null default now(), note text);
alter table public.lab_oos_registry enable row level security;
-- Freeze the cutoffs already used, so they can't move now.
insert into public.lab_oos_registry (family, oos_before, note)
select t.family, (min(t.verdict -> 'oos' ->> 'before'))::timestamptz, 'from first recorded verdict'
  from public.lab_rt_trials t where t.verdict ? 'oos' and t.verdict -> 'oos' ->> 'before' is not null group by t.family
on conflict do nothing;
insert into public.lab_rt_verdicts (run_key, oos_before, trials_used, verdict, at)
select run_key, (verdict -> 'oos' ->> 'before')::timestamptz, (verdict ->> 'trials')::int, verdict, created_at
  from public.lab_rt_trials t where verdict is not null and not exists (select 1 from public.lab_rt_verdicts v where v.run_key = t.run_key);

create or replace function public.lab_ledger_guard()
returns trigger language plpgsql as $$
begin
  if tg_table_name = 'lab_rt_verdicts' then
    raise exception 'lab_rt_verdicts is append-only';
  end if;
  if tg_table_name = 'lab_rt_trials' then
    if (tg_op = 'DELETE' and old.run_key not like 'tmp:%') then raise exception 'experiment % is permanent (use a tmp: key for scratch runs)', old.run_key; end if;
    if tg_op = 'UPDATE' and old.run_key not like 'tmp:%' and (new.run_key, new.strategy_key, new.family, new.params, new.is_baseline, new.created_at)
         is distinct from (old.run_key, old.strategy_key, old.family, old.params, old.is_baseline, old.created_at) then
      raise exception 'experiment % is permanent: register a new run key for a new version', old.run_key;
    end if;
  else -- lab_rt_signals
    if tg_op = 'DELETE' and old.run_key not like 'tmp:%' then raise exception 'signals of % are permanent', old.run_key; end if;
    if tg_op = 'UPDATE' and old.run_key not like 'tmp:%' and (new.run_key, new.strategy_key, new.asset, new.tf, new.side, new.placed_at, new.entry, new.stop, new.tp, new.valid_bars, new.hold_bars)
         is distinct from (old.run_key, old.strategy_key, old.asset, old.tf, old.side, old.placed_at, old.entry, old.stop, old.tp, old.valid_bars, old.hold_bars) then
      raise exception 'signals of % are permanent (only results may be filled in)', old.run_key;
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists lab_rt_trials_guard on public.lab_rt_trials;
create trigger lab_rt_trials_guard before update or delete on public.lab_rt_trials for each row execute function public.lab_ledger_guard();
drop trigger if exists lab_rt_signals_guard on public.lab_rt_signals;
create trigger lab_rt_signals_guard before update or delete on public.lab_rt_signals for each row execute function public.lab_ledger_guard();
drop trigger if exists lab_rt_verdicts_guard on public.lab_rt_verdicts;
create trigger lab_rt_verdicts_guard before update or delete on public.lab_rt_verdicts for each row execute function public.lab_ledger_guard();

drop function if exists public.lab_rt_run(text, text, text, jsonb, boolean);
create or replace function public.lab_rt_run(p_run text, p_key text, p_family text, p_params jsonb, p_baseline boolean default false, p_meta jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if p_run like 'tmp:%' then
    delete from lab_rt_signals where run_key = p_run;
    delete from lab_rt_trials where run_key = p_run;
  elsif exists (select 1 from lab_rt_trials where run_key = p_run) then
    raise exception 'run key % already exists; experiments are append-only — use a new key (e.g. %:v2) or tmp:% for scratch', p_run, p_run, p_run;
  end if;
  insert into lab_rt_trials (run_key, strategy_key, family, params, is_baseline, hypothesis, rationale, source, dataset, agent, related_trials)
  values (p_run, p_key, p_family, p_params, p_baseline, p_meta ->> 'hypothesis', p_meta ->> 'rationale', p_meta ->> 'source',
          coalesce(p_meta ->> 'dataset', 'bt_candles 4h + lab_bars_1d'), coalesce(p_meta ->> 'agent', current_user),
          (select count(*) from lab_rt_trials where family = p_family and not is_baseline and run_key not like 'tmp:%'));
end $$;

-- The gate, with the variant count, OOS cutoff and baseline enforced by the database instead of the caller.
create or replace function public.lab_gate(p_run text, p_baseline text, p_oos_before timestamptz, p_trials int default 1)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v jsonb; a record; o record; bl record; boot5 numeric; folds jsonb; fpos int; fn int; regimes jsonb; t_req numeric; reasons text[] := '{}';
  verdict text; arr numeric[]; nn int; worst numeric; best record; tr lab_rt_trials; v_oos timestamptz; v_trials int;
begin
  if p_run like 'tmp:%' then raise exception 'tmp: runs are scratch and cannot be gated'; end if;
  select * into tr from lab_rt_trials where run_key = p_run;
  if tr.run_key is null then raise exception 'unknown run %', p_run; end if;
  -- variants: never fewer than the family has actually tried
  v_trials := greatest(coalesce(p_trials, 1), (select count(*)::int from lab_rt_trials where family = tr.family and not is_baseline and run_key not like 'tmp:%'));
  -- out-of-sample cutoff: fixed per family on first use
  insert into lab_oos_registry (family, oos_before, note) values (tr.family, p_oos_before, 'set by first gate call') on conflict do nothing;
  select oos_before into v_oos from lab_oos_registry where family = tr.family;

  select count(*) setups, count(r_net) n, avg(r_net) m, stddev_samp(r_net) sd, sum(coalesce(r_net, 0)) / nullif(count(*), 0) per_setup,
         count(*) filter (where outcome = 'ran_away') ran_away, count(*) filter (where outcome = 'expired') expired,
         sum(r_net) total, min(placed_at) t0, max(placed_at) t1, avg(mfe_r) filter (where outcome = 'target') mfe_win
    into a from lab_rt_signals where run_key = p_run and outcome is not null;
  select count(r_net) n, avg(r_net) m, sum(coalesce(r_net,0)) / nullif(count(*),0) per_setup into o
    from lab_rt_signals where run_key = p_run and outcome is not null and placed_at < v_oos;
  select count(r_net) n, avg(r_net) m, sum(coalesce(r_net,0)) / nullif(count(*),0) per_setup into bl
    from lab_rt_signals where run_key = p_baseline and outcome is not null;
  select array_agg(r_net) into arr from lab_rt_signals where run_key = p_run and r_net is not null;
  nn := coalesce(array_length(arr, 1), 0);
  if nn >= 10 then
    select percentile_cont(0.05) within group (order by bm) into boot5
      from (select b, avg(arr[1 + floor(random() * nn)::int]) bm from generate_series(1, 1000) b, generate_series(1, nn) k group by b) z;
  end if;
  select jsonb_agg(jsonb_build_object('fold', f, 'from', f0::date, 'n', fnn, 'avg_r', round(fm, 3)) order by f), count(*) filter (where fm > 0), count(*)
    into folds, fpos, fn
    from (select f, min(placed_at) f0, count(*) fnn, avg(r_net) fm from (select placed_at, r_net, ntile(6) over (order by placed_at) f
            from lab_rt_signals where run_key = p_run and r_net is not null) x group by f) y;
  select jsonb_object_agg(coalesce(regime_trend, 'n/a'), jsonb_build_object('n', rn, 'avg_r', round(rm, 3), 'per_setup', round(rps, 3))), min(rm) filter (where rn >= 20)
    into regimes, worst
    from (select regime_trend, count(r_net) rn, avg(r_net) rm, sum(coalesce(r_net,0)) / nullif(count(*),0) rps
            from lab_rt_signals where run_key = p_run and outcome is not null group by 1) r;
  select regime_trend, count(r_net) rn, avg(r_net) rm, avg(r_net) / nullif(stddev_samp(r_net) / sqrt(count(r_net)::numeric), 0) rt into best
    from lab_rt_signals where run_key = p_run and r_net is not null and regime_trend is not null group by 1 having count(r_net) >= 30 order by avg(r_net) desc limit 1;
  t_req := greatest(1.65, sqrt(2 * ln(greatest(v_trials, 1)::numeric)));

  if coalesce(a.n, 0) < 60 then reasons := reasons || format('only %s filled trades (need 60)', coalesce(a.n, 0)); end if;
  if coalesce(o.n, 0) < 30 then reasons := reasons || format('only %s out-of-sample trades (need 30)', coalesce(o.n, 0));
  elsif o.m <= 0 then reasons := reasons || format('out-of-sample average %sR', round(o.m, 3)); end if;
  if coalesce(boot5, -1) <= 0 then reasons := reasons || format('bootstrap 5th percentile %sR (needs > 0)', round(boot5, 3)); end if;
  if a.n >= 2 and coalesce(a.m / nullif(a.sd / sqrt(a.n::numeric), 0), 0) < t_req then
    reasons := reasons || format('t-stat %s below %s required after %s variants', round(a.m / nullif(a.sd / sqrt(a.n::numeric), 0), 2), round(t_req, 2), v_trials); end if;
  if coalesce(fpos, 0) < 4 then reasons := reasons || format('positive in %s of %s time folds (need 4)', coalesce(fpos, 0), coalesce(fn, 0)); end if;
  if coalesce(bl.n, 0) < 30 then
    reasons := reasons || format('no usable random baseline (%s graded baseline trades, need 30)', coalesce(bl.n, 0));
  elsif coalesce(a.per_setup, 0) < coalesce(bl.per_setup, 0) + 0.05 then
    reasons := reasons || format('does not beat random entries by 0.05R per setup (%s vs %s)', round(a.per_setup, 3), round(bl.per_setup, 3)); end if;
  if worst is not null and worst < -0.15 then reasons := reasons || format('loses %sR a trade in its worst regime', round(worst, 3)); end if;

  verdict := case when cardinality(reasons) = 0 then 'pass'
                  when best.rn >= 30 and best.rm > 0.15 and best.rt >= t_req then 'regime_only'
                  else 'fail' end;
  v := jsonb_build_object('verdict', verdict, 'reasons', to_jsonb(reasons),
    'setups', a.setups, 'filled', a.n, 'ran_away', a.ran_away, 'expired', a.expired,
    'avg_r', round(a.m, 3), 'r_per_setup', round(a.per_setup, 3), 'total_r', round(a.total, 1), 't_stat', round(a.m / nullif(a.sd / sqrt(nullif(a.n, 0)::numeric), 0), 2),
    't_required', round(t_req, 2), 'trials', v_trials, 'trials_requested', p_trials, 'boot5_r', round(boot5, 3), 'avg_mfe_winners', round(a.mfe_win, 2),
    'oos', jsonb_build_object('before', v_oos::date, 'requested', p_oos_before::date, 'n', o.n, 'avg_r', round(o.m, 3), 'r_per_setup', round(o.per_setup, 3)),
    'baseline', jsonb_build_object('run', p_baseline, 'n', bl.n, 'avg_r', round(bl.m, 3), 'r_per_setup', round(bl.per_setup, 3)),
    'folds', folds, 'folds_positive', fpos, 'regimes', regimes,
    'best_regime', case when best.regime_trend is not null then jsonb_build_object('trend', best.regime_trend, 'n', best.rn, 'avg_r', round(best.rm, 3), 't', round(best.rt, 2)) end,
    'from', a.t0::date, 'to', a.t1::date);
  insert into lab_rt_verdicts (run_key, baseline_key, oos_before, trials_used, verdict) values (p_run, p_baseline, v_oos, v_trials, v);
  update lab_rt_trials set verdict = v where run_key = p_run;
  return v;
end $$;

revoke all on function public.mb_ps_evidence_calc(numeric[], timestamptz, text, timestamptz), public.mb_ps_evidence(text), public.mb_ps_validation(text),
  public.lab_rt_run(text, text, text, jsonb, boolean, jsonb), public.lab_gate(text, text, timestamptz, int),
  public.lab_ledger_guard(), public.mb_exec_context() from public, anon, authenticated;
revoke all on public.promotion_rules, public.lab_rt_verdicts, public.lab_oos_registry, public.exec_orders, public.v_exec_queue, public.v_exec_cancel
  from anon, authenticated;

-- D. Public copy: "Validated" now means re-test pass AND a forward record (30+ days, 20+ trades, positive after costs).
-- The two 4H breakouts have the re-test pass but ~11 days forward, so their summaries say what is true today.
-- The Validated badge appears on its own once mb_ps_tune marks them validated.
update public.strategy_public set summary = replace(summary, 'Validated on four years of data.', 'Re-tested on four years of data.')
 where summary like '%Validated on four years of data.%';
