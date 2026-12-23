-- CR-177 follow-up (12/23): the pump-fade shorts could never reach Stavros through the order desk.
-- They enter at the next open and their signal is good for one hour (1H) or one candle (4H), but the desk
-- (a) skipped any setup with under 30 minutes left, and (b) skipped a short whose price was already above the entry.
-- The 8:00 AM ZEC short (PS-261223-1500-ZEC-RF1HPUS) was skipped both ways and only went to the log.
-- Fix, for rf1h_pump / rf4h_pump only: 10 minutes left is enough, and a short may go out while price is up to 1%
-- above the entry (a sell limit there fills at once at the same or a better price; the stop and size stay as planned).
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def, $o$p.valid_until > now() + interval '30 minutes'$o$,
    $n$p.valid_until > now() + case when p.strategy_key in ('rf1h_pump', 'rf4h_pump') then interval '10 minutes' else interval '30 minutes' end$n$);
  if v_new = v_def then raise exception 'patch failed: window'; end if;
  v_def := v_new;
  v_new := replace(v_def, $o$continue when v_px.c is null or (s.side = 'short' and (v_px.c >= s.entry or v_px.c <= v_tp))$o$,
    $n$continue when v_px.c is null or (s.side = 'short' and ((v_px.c >= s.entry and not (s.strategy_key in ('rf1h_pump', 'rf4h_pump') and v_px.c <= s.entry * 1.01)) or v_px.c <= v_tp))$n$);
  if v_new = v_def then raise exception 'patch failed: price side'; end if;
  execute v_new;
end $$;
