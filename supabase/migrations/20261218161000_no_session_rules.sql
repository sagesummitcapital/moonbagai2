-- Stavros 12/18 8:10 AM: "no? i want positive and winning strategies to come to me. time of day and number of trades do not matter."
-- The desk already ignores session blocks (CR-167); the learner must stop creating and announcing them.
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_filter_learn'::regproc);
  v_new := replace(v_def, $o$             union all select 'session', session, r_net from v_paper_all where strategy_status = 'live' and signal_at > now() - interval '90 days'
$o$, '');
  if v_new = v_def then raise exception 'patch failed: filter_learn'; end if;
  execute v_new;
  update prop_filter_rules set active = false, reason = 'time of day is never a filter (Stavros 12/18)', updated_at = now() where kind = 'session';
end $$;
