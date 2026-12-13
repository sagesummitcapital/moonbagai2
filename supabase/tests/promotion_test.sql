-- Tests for the promotion gate and the experiment ledger (migration 20261213150000).
-- Run inside a transaction that is rolled back, e.g. in the SQL editor:
--   begin; \i supabase/tests/promotion_test.sql; rollback;
-- Any failed check raises an exception naming it.
do $$
declare e jsonb; ok boolean;
begin
  -- 1) zero forward trades must NOT pass, even with a re-test pass and a long paper period
  e := mb_ps_evidence_calc('{}'::numeric[], now() - interval '90 days', 'pass');
  if (e ->> 'meets')::boolean then raise exception 'FAIL zero forward trades passed: %', e; end if;

  -- 2) enough trades, positive, but only 10 days of paper -> fail
  e := mb_ps_evidence_calc(array_fill(0.3::numeric, array[25]), now() - interval '10 days', 'pass');
  if (e ->> 'meets')::boolean then raise exception 'FAIL 10-day paper period passed: %', e; end if;

  -- 3) 30+ days, 25 trades at +0.3R, re-test pass -> meets
  e := mb_ps_evidence_calc(array_fill(0.3::numeric, array[25]), now() - interval '31 days', 'pass');
  if not (e ->> 'meets')::boolean then raise exception 'FAIL good record rejected: %', e; end if;

  -- 4) same record without a re-test pass -> fail
  e := mb_ps_evidence_calc(array_fill(0.3::numeric, array[25]), now() - interval '31 days', 'unproven');
  if (e ->> 'meets')::boolean then raise exception 'FAIL passed without re-test: %', e; end if;

  -- 5) negative expectancy -> fail
  e := mb_ps_evidence_calc(array_fill(-0.1::numeric, array[25]), now() - interval '31 days', 'pass');
  if (e ->> 'meets')::boolean then raise exception 'FAIL negative expectancy passed: %', e; end if;

  -- 6) drawdown: 12 straight losses of 1R then a recovery -> max_dd 12 > 10 -> fail, and dd is computed right
  e := mb_ps_evidence_calc(array_cat(array_fill(-1::numeric, array[12]), array_fill(1.5::numeric, array[12])), now() - interval '40 days', 'pass');
  if (e ->> 'max_dd_r')::numeric <> 12 then raise exception 'FAIL drawdown math: %', e; end if;
  if (e ->> 'meets')::boolean then raise exception 'FAIL deep drawdown passed: %', e; end if;

  -- 7) ledger: a real run key cannot be registered twice
  perform lab_rt_run('test:ledger:1', 'test', 'test_family', '{}'::jsonb);
  begin
    perform lab_rt_run('test:ledger:1', 'test', 'test_family', '{"x":1}'::jsonb);
    raise exception 'FAIL run key overwritten';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 8) ledger: trials and signals cannot be deleted or have rules edited; results can be filled in
  insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
  values ('test:ledger:1', 'test', 'BTC', '4h', 'long', now() - interval '1 day', 100, 95, 110, 1, 10);
  update lab_rt_signals set outcome = 'target', r_net = 1.9 where run_key = 'test:ledger:1';
  begin
    update lab_rt_signals set entry = 99 where run_key = 'test:ledger:1';
    raise exception 'FAIL signal rule edited';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin
    delete from lab_rt_trials where run_key = 'test:ledger:1';
    raise exception 'FAIL trial deleted';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- 9) scratch keys can be re-run
  perform lab_rt_run('tmp:test', 'test', 'test_family', '{}'::jsonb);
  perform lab_rt_run('tmp:test', 'test', 'test_family', '{}'::jsonb);

  -- 10) gate: a missing baseline fails, the variant count can't be lowered, and the OOS cutoff is fixed per family
  e := lab_gate('test:ledger:1', 'no-such-baseline', now(), 1);
  if not (e -> 'reasons')::text like '%no usable random baseline%' then raise exception 'FAIL missing baseline not flagged: %', e; end if;
  perform lab_rt_run('test:ledger:2', 'test', 'test_family', '{}'::jsonb);
  perform lab_rt_run('test:ledger:3', 'test', 'test_family', '{}'::jsonb);
  e := lab_gate('test:ledger:1', 'no-such-baseline', now() - interval '1 year', 1);
  if (e ->> 'trials')::int < 3 then raise exception 'FAIL variant count from caller: %', e; end if;
  if (e -> 'oos' ->> 'before')::date <> now()::date then raise exception 'FAIL OOS cutoff moved: %', e; end if;
  if (select count(*) from lab_rt_verdicts where run_key = 'test:ledger:1') <> 2 then raise exception 'FAIL verdicts not appended'; end if;
  begin
    delete from lab_rt_verdicts where run_key = 'test:ledger:1';
    raise exception 'FAIL verdict deleted';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;

  raise notice 'promotion/ledger tests: all passed';
end $$;
