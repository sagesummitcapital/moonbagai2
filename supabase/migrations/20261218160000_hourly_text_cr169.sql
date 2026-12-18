-- Text only (Grok #2025 item 3): the hourly note and order book still quoted the old $60 / 3-slot rules. Sizing itself is unchanged.
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_hourly_setups'::regproc);
  v_new := replace(v_def, $o$($60 risk, hold to 2R; up to 3 new a day, 3 open, 2 losses end the day)$o$,
    $n$(CR-169: 2.7%% of start on the first shot, 2.0%% after a loss; one trade at a time, hold to 2R)$n$);
  if v_new = v_def then raise exception 'patch failed: hourly text'; end if;
  execute v_new;
  v_def := pg_get_functiondef('public.mb_order_book_text'::regproc);
  v_new := replace(v_def, $o$format(' (%s of 3 slots used)', count(*))$o$, $n$format(' (%s working; one trade at a time, CR-169)', count(*))$n$);
  if v_new = v_def then raise exception 'patch failed: order book text'; end if;
  execute v_new;
end $$;
