-- #1653: mb_limit_desk failed every run from 20:31 UTC 12/14: "invalid repetition count(s)". Postgres caps a regex
-- repeat at 255, and the FILL CONFIRMED match used {0,600}. Dormant until the first active prop order (ZEC/INJ).
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$'FILL(ED)? CONFIRMED[^\n]{0,600}'$o$, $n$'FILL(ED)? CONFIRMED[^\n]*'$n$);
  if v_new = v_def then raise exception 'patch failed: mb_limit_desk regex'; end if;
  execute v_new;
end $$;
