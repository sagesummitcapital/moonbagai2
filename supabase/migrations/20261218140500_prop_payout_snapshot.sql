-- CR-169: a logged payout writes the new balance as a snapshot, so equity drops with the balance at once
-- (mb_prop_balance only subtracts payouts AFTER the newest snapshot, so nothing is counted twice).
do $$
declare v_def text := pg_get_functiondef('public.mb_prop_payout'::regproc); v_new text;
begin
  v_new := replace(v_def, '  return jsonb_build_object(''payout_id''',
    '  insert into prop_snapshots (account_id, balance, equity, source, note, at)
    values (p_account, a.starting_balance + v_profit - round(p_gross, 2), a.starting_balance + v_profit - round(p_gross, 2), ''claude'', format(''after payout %s'', v_id), p_at);
  return jsonb_build_object(''payout_id''');
  if v_new = v_def then raise exception 'patch failed: payout snapshot'; end if;
  execute v_new;
end $$;
