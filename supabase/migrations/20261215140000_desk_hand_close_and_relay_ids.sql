-- 12/15 trade-flow review (Stavros: "i want to understand trade flow ... lets improve if we can").
-- (1) Hand closes he reports through Grok now close the prop order, so the slot frees up. Before: SOL/TIA (#1720)
--     stayed "filled" (holding 2 of 3 slots) because the desk only closed orders on stop or target.
-- (2) The relay reminder also accepts a confirmation by note number ("RELAYED 1649"); #1659/#1660/#1667 were false reminders.
-- Data repair done by hand the same day (not repeated here): trades MBT-2026-12-15-SOL-001 / TIA-001 logged from Grok #1699/#1706/#1720.
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$  -- A) WATCH every active / filled order$o$, $n$  -- (CR-151) he closed it by hand, told through Grok: a note naming the order with "closed" frees the slot
  update prop_orders po set status = 'closed', reason = 'closed by hand by Stavros (via Grok #' || jj.id || ')', updated_at = now()
    from desk_journal jj
   where po.status = 'filled' and jj.author <> 'claude' and jj.created_at > po.updated_at - interval '1 hour'
     and (jj.body ~* (po.signal_id || '[^\n]{0,120}\mclosed\M') or jj.body ~* ('\mCLOSED\M[^\n]{0,60}' || po.signal_id));
  -- A) WATCH every active / filled order$n$);
  if v_new = v_def then raise exception 'patch failed: mb_limit_desk hand close'; end if;
  execute v_new;

  v_def := pg_get_functiondef('public.mb_relay_check'::regproc);
  v_new := replace(v_def, $o$and g.body like '%' || r.sid || '%');$o$,
    $n$and (g.body like '%' || r.sid || '%' or g.body ~ ('RELAYED #?' || r.id || '\M')));$n$);
  if v_new = v_def then raise exception 'patch failed: mb_relay_check'; end if;
  execute v_new;
end $$;
