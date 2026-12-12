-- QA 2026-12-11: setup "reasoning" text leaked strategy internals to members, the agent API and webhooks
-- (e.g. "0.5 x 1h ATR through the swing_4h", "below the 30-candle low; 20-day avg < 50-day", "stop 3 ATR above").
-- Rule: strategy internals never leave the database. Members get a plain plan sentence instead, built from the
-- numbers they already see (entry, stop, first target, planned R). invalid_if stays: it's the cancel condition.
-- Same in-place patch style as 20261211224000_strategy_cleanup.sql, so the rest of pub_setup_rows is untouched.

do $$
declare d text;
begin
  d := pg_get_functiondef('public.pub_setup_rows(timestamptz)'::regprocedure);

  -- signal stream
  d := replace(d, $a$pub_clean(p.reasoning), null, null, null,$a$,
    $a$format('%s %s from %s, stop %s, target %s (%sR planned).', pub_sym(p.coin), p.side, trim_scale(p.entry), trim_scale(p.stop), trim_scale(p.tp),
              coalesce(trim_scale(round(abs(p.tp - p.entry) / nullif(abs(p.entry - p.stop), 0), 2))::text, '?')), null, null, null,$a$);

  -- level stream
  d := replace(d, $a$case when o.level_kind in ('swing_4h', 'pdh', 'pdl') or o.level_kind like 'fib%' then pub_clean(o.reasoning)
              else format('%s %s limit at %s, stop %s, first target %s.', pub_sym(o.symbol), o.direction, o.limit_price, o.stop, o.tp1) end,
         pub_clean(o.bull_case), pub_clean(o.bear_case), pub_clean(o.invalid_if),$a$,
    $a$format('%s %s limit at %s, stop %s, first target %s.', pub_sym(o.symbol), o.direction, trim_scale(o.limit_price), trim_scale(o.stop), trim_scale(o.tp1)),
         null, null, pub_clean(o.invalid_if),$a$);

  if position('pub_clean(p.reasoning)' in d) > 0 or position('pub_clean(o.reasoning)' in d) > 0 or position('pub_clean(o.bull_case)' in d) > 0 then
    raise exception 'pub_setup_rows reasoning patch did not apply';
  end if;
  execute d;
end $$;
