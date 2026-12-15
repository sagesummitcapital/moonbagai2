-- #1757 item 6 (CR-158): FILLED is said only for an order he confirmed placing. #1704: XRP got "FILLED … he is in" though he
-- never placed it. Unconfirmed → "LIMIT TRADED, NOT CONFIRMED PLACED", and "NOT PLACED <id>" frees that order too.
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_limit_desk'::regproc);
  v_new := replace(v_def,
    $o$format('FOR GROK — FILLED %s · %s %s limit %s has traded (if his order was resting, he is in). Stop %s · target %s (2R). Hold to 2R: no partials, no break-even move. Ask him to confirm and log it (POST /trades, venue breakout, %s).', o.signal_id, o.coin, upper(o.side), mb_px(o.entry), mb_px(o.stop), mb_px(o.tp), o.account_id)$o$,
    $n$case when o.placed_at is not null then
            format('FOR GROK — FILLED %s · %s %s limit %s has traded and he confirmed placing it, so he is in. Stop %s · target %s (2R). Hold to 2R: no partials, no break-even move. Log it now (POST /trades, venue breakout, %s, setup id in origin_notes).', o.signal_id, o.coin, upper(o.side), mb_px(o.entry), mb_px(o.stop), mb_px(o.tp), o.account_id)
          else
            format('FOR GROK — LIMIT TRADED, NOT CONFIRMED PLACED %s · %s %s limit %s has traded, but he never confirmed placing it. Ask him once: if he is in, post "FILL CONFIRMED %s" and log it (stop %s · target %s, hold to 2R); if not, post "NOT PLACED %s" to free the slot.', o.signal_id, o.coin, upper(o.side), mb_px(o.entry), o.signal_id, mb_px(o.stop), mb_px(o.tp), o.signal_id)
          end$n$);
  if v_new = v_def then raise exception 'patch failed: filled text'; end if;
  v_def := v_new;
  v_new := replace(v_def,
    $o$update prop_orders po set status = 'cancelled', reason = 'cancelled or skipped by Stavros (via Grok #' || jj.id || ')', updated_at = now()
    from desk_journal jj
   where po.status = 'active' and$o$,
    $n$update prop_orders po set status = 'cancelled', reason = 'cancelled or skipped by Stavros (via Grok #' || jj.id || ')', updated_at = now()
    from desk_journal jj
   where (po.status = 'active' or (po.status = 'filled' and po.placed_at is null)) and$n$);
  if v_new = v_def then raise exception 'patch failed: not placed'; end if;
  execute v_new;
end $$;
