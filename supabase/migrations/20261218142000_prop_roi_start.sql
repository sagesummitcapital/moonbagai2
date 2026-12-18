-- CR-169: the scoreboard counts from the open $85 eval (Stavros 2026-12-18: "lets start from this open eval - it was $85 for 10k account").
-- Earlier evals stay on file in prop_accounts; they are only left out of the ROI totals.
do $$
declare v_def text := pg_get_functiondef('public.mb_prop_roi'::regproc); v_new text;
begin
  v_new := replace(v_def, 'where firm_key = ''breakout''', 'where firm_key = ''breakout'' and opened_at >= ''2026-12-03 00:00+00''');
  v_new := replace(v_new, 'on %s evals (', 'on %s eval(s) since Dec 3 (');
  if (length(v_new) - length(replace(v_new, '2026-12-03', ''))) / 10 <> 2 or v_new not like '%since Dec 3%' then raise exception 'patch failed: roi start'; end if;
  execute v_new;
  if (mb_prop_roi()->>'fees')::numeric <> 85 then raise exception 'roi start: fees are %', mb_prop_roi()->>'fees'; end if;
end $$;
