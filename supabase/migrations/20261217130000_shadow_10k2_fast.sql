-- mb_hourly_setups timed out 12/16 3 PM and 12/17 4 AM inside mb_shadow_10k2 (watchdog #1945, #1973):
-- its EXISTS ran a LIKE scan of desk_journal once per filled signal (~9.5s). Read the "SEND TO STAVROS NOW" ids once instead.
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_shadow_10k2'::regproc);
  v_new := replace(v_def,
    $o$            where exists (select 1 from desk_journal j where j.author = 'claude' and j.body like 'FOR GROK — SEND TO STAVROS NOW ' || p.signal_id || ' %')$o$,
    $n$            where p.signal_id in (select substring(j.body from '^FOR GROK — SEND TO STAVROS NOW (\S+) ') from desk_journal j
                                   where j.author = 'claude' and j.body like 'FOR GROK — SEND TO STAVROS NOW %')$n$);
  if v_new = v_def then raise exception 'patch failed: shadow'; end if;
  execute v_new;
end $$;
