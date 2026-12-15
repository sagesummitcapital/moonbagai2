-- Stavros 12/15: "yes" — the paper record counts a fill only once the alert is out.
-- Before: a live signal was graded from its 4H bar close (signal_at), i.e. from the 15m bar that opens at the limit price,
-- 15 minutes before the PROP TRADE / PLACE LIMIT note existed (883 of the live signals since 11/22 filled that way).
-- Now: live signals start watching at the 15m bar the alert went out in (created_at, floored to 15 min). Backtests unchanged.
-- Applied 12/15 with a one-time regrade of those 883 signals (reset to pending, then mb_ps_resolve); old values in prop_signals_regrade_1215.
create table if not exists prop_signals_regrade_1215 as
  select signal_id, status, filled_at, exit_at, exit_px, r_gross, r_net, mfe_r, pnl_pct, mfe_pct, mae_pct, now() saved_at
    from prop_signals where not is_backtest;
revoke all on prop_signals_regrade_1215 from anon, authenticated;
alter table prop_signals_regrade_1215 enable row level security;

do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_ps_resolve(text)'::regprocedure);
  v_new := replace(v_def, $o$ts >= coalesce(s.filled_at, s.signal_at) - case$o$,
    $n$ts >= coalesce(s.filled_at, case when s.is_backtest then s.signal_at else greatest(s.signal_at, date_bin('15 minutes', s.created_at, timestamptz '2000-01-01')) end) - case$n$);
  if v_new = v_def then raise exception 'patch failed: mb_ps_resolve start'; end if;
  execute v_new;
end $$;
