-- Fix inside the 12/28 order-tracking change Stavros approved: when he says NOT FILLED for a touched order whose setup has
-- already expired (or after EXPIRY CHECK), the order is done. Before, it went back to "resting" and the next run sent a
-- needless CANCEL NOW (ZEC PS-261230-1000, #2496 then #2497).
create or replace function pg_temp.mb_patch(p_fn regprocedure, p_old text, p_new text, p_count int default 1) returns void language plpgsql as $p$
declare d text; n int;
begin
  d := pg_get_functiondef(p_fn);
  n := (length(d) - length(replace(d, p_old, ''))) / greatest(length(p_old), 1);
  if n <> p_count then raise exception 'patch found % matches', n; end if;
  execute replace(d, p_old, p_new);
end $p$;
do $do$ begin
  perform pg_temp.mb_patch('public.mb_limit_desk()'::regprocedure,
    $$  update prop_orders po set status = 'active', reason = 'still resting per Stavros (via Grok #' || jj.id || ')', updated_at = jj.created_at$$,
    $$  update prop_orders po set status = case when po.expiry_checked_at is not null or coalesce((select ps.valid_until from prop_signals ps where ps.signal_id = po.signal_id), now()) <= now() then 'cancelled' else 'active' end,
         reason = case when po.expiry_checked_at is not null or coalesce((select ps.valid_until from prop_signals ps where ps.signal_id = po.signal_id), now()) <= now()
                       then 'never filled, setup expired: no cancel ping needed (via Grok #' || jj.id || ')' else 'still resting per Stavros (via Grok #' || jj.id || ')' end,
         updated_at = jj.created_at$$);
end $do$;
