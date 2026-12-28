-- Stavros 12/28 8:15 AM Phoenix, "yes" to: (1) the 1H pump-fade short is live only while BTC is down 15%+ over 30 days
-- (tied to the 30-day move, not a date or price; the 4H one keeps its normal gate), and (2) the order-tracking fixes with two safeguards:
--   a touched order is TOUCHED — UNCONFIRMED until FILL CONFIRMED, keeps its slot and still gets stop/target alerts worded "if he is in" (CR-179);
--   at expiry an unconfirmed touched order gets EXPIRY CHECK: cancel only if still resting (CR-181);
--   Grok's "RESULT CONFIRMED <id>" frees the slot; the touch check starts at the first full candle after PLACED.
-- Also: hourly header shows the CR-177 bar, and the trade text follows his 12/26 exit rule (target 2R, early close at S/R is his call).

alter table public.prop_orders add column if not exists fill_confirmed boolean not null default false;
alter table public.prop_orders add column if not exists expiry_checked_at timestamptz;
update public.prop_orders set fill_confirmed = true where reason like 'fill reported by Stavros%';
alter table public.prop_strategies add column if not exists gate_only text[];
comment on column public.prop_strategies.gate_only is 'If set, the regime gate only counts these regime keys for this strategy (rf1h_pump: btc_down15, Stavros 12/28).';
update public.prop_strategies set gate_only = array['btc_down15'] where strategy_key = 'rf1h_pump';

create or replace function pg_temp.mb_patch(p_fn regprocedure, p_old text, p_new text, p_count int default 1) returns void language plpgsql as $p$
declare d text; n int;
begin
  d := pg_get_functiondef(p_fn);
  n := (length(d) - length(replace(d, p_old, ''))) / greatest(length(p_old), 1);
  if n <> p_count then raise exception 'patch on % found % matches (want %): %', p_fn, n, p_count, left(p_old, 90); end if;
  execute replace(d, p_old, p_new);
end $p$;

do $do$
begin
  -- 1. regime gate honours gate_only
  perform pg_temp.mb_patch('public.mb_regime_gate()'::regprocedure,
    $$r.verdict = 'pass' and mb_regime_on(r.regime_key, v_st)$$,
    $$r.verdict = 'pass' and mb_regime_on(r.regime_key, v_st) and (s.gate_only is null or r.regime_key = any (s.gate_only))$$, 3);

  -- 2. desk: Grok cancel also covers unconfirmed touched orders and unconfirmed results
  perform pg_temp.mb_patch('public.mb_limit_desk()'::regprocedure,
    $$where (po.status = 'active' or (po.status = 'filled' and po.placed_at is null)) and jj.author <> 'claude'$$,
    $$where (po.status = 'active' or (po.status = 'filled' and (po.placed_at is null or not po.fill_confirmed)) or (po.status = 'closed' and po.reason like 'unconfirmed:%')) and jj.author <> 'claude'$$);
  -- 3. NOT FILLED / STILL RESTING applies to any unconfirmed touch
  perform pg_temp.mb_patch('public.mb_limit_desk()'::regprocedure,
    $$where po.status = 'filled' and coalesce(po.reason, '') not like 'fill reported by Stavros%' and jj.author$$,
    $$where po.status = 'filled' and not po.fill_confirmed and jj.author$$);
  -- 4. FILL CONFIRMED confirms a resting or touched order (keeps the touch time so the stop/target watch has no gap)
  perform pg_temp.mb_patch('public.mb_limit_desk()'::regprocedure,
    $$  update prop_orders po set status = 'filled', placed_at = coalesce(po.placed_at, jj.created_at), reason = 'fill reported by Stavros (via Grok #' || jj.id || ')', updated_at = now()
    from desk_journal jj
   where po.status = 'active' and$$,
    $$  update prop_orders po set reason = 'confirmed fill: ' || substr(po.reason, 14), fill_confirmed = true
    from desk_journal jj
   where po.status = 'closed' and po.reason like 'unconfirmed:%' and jj.author <> 'claude' and jj.created_at > po.created_at
     and jj.body ~* ('FILL(ED)? CONFIRMED[^\n]*' || po.signal_id);
  update prop_orders po set status = 'filled', fill_confirmed = true, placed_at = coalesce(po.placed_at, jj.created_at), reason = 'fill reported by Stavros (via Grok #' || jj.id || ')',
         updated_at = case when po.status = 'filled' then po.updated_at else jj.created_at end
    from desk_journal jj
   where (po.status = 'active' or (po.status = 'filled' and not po.fill_confirmed)) and$$);
  -- 5. RESULT CONFIRMED frees the slot
  perform pg_temp.mb_patch('public.mb_limit_desk()'::regprocedure,
    $$'\mCLOSED\M[^\n]{0,60}' || po.signal_id)$$,
    $$'\mCLOSED\M[^\n]{0,60}' || po.signal_id) or jj.body ~* ('RESULT CONFIRMED[^\n]{0,160}' || po.signal_id)$$);
  -- 6. touch check starts with the first full candle after he placed it (or after the note, if not confirmed placed)
  perform pg_temp.mb_patch('public.mb_limit_desk()'::regprocedure,
    $$else o.created_at - interval '15 minutes' end;$$,
    $$else coalesce(o.placed_at, o.created_at) end;$$);
  -- 7. touched-note wording
  perform pg_temp.mb_patch('public.mb_limit_desk()'::regprocedure,
    $$hold to 2R, no partials, no break-even move); if it is still resting, reply "NOT FILLED %s".'$$,
    $$target 2R, an early close at support/resistance is his call); if it is still resting, reply "NOT FILLED %s". Until he confirms, this order is TOUCHED — UNCONFIRMED, not a fill: it keeps its slot, stop and target alerts will say "if he is in", and at expiry you get EXPIRY CHECK.'$$);
  perform pg_temp.mb_patch('public.mb_limit_desk()'::regprocedure,
    $$(stop %s · target %s, hold to 2R); if not, post "NOT PLACED %s" to free the slot.'$$,
    $$(stop %s · target %s); if not, post "NOT PLACED %s" to free the slot. Until then it is TOUCHED — UNCONFIRMED, not a fill.'$$);
  -- 8. unconfirmed results say "if he is in"; EXPIRY CHECK for unconfirmed touched orders
  perform pg_temp.mb_patch('public.mb_limit_desk()'::regprocedure,
    $$        update prop_orders set status = 'closed', reason = v_why, updated_at = now() where signal_id = o.signal_id;
        insert into desk_journal (author, recorded_by, kind, coin, body) values ('claude','claude','note', o.coin,
          format('FOR GROK — RESULT %s · %s %s: %s. Check his real close and log it.', o.signal_id, o.coin, upper(o.side), v_why));
        n_close := n_close + 1;
      end if;$$,
    $$        update prop_orders set status = 'closed', reason = case when o.fill_confirmed then v_why else 'unconfirmed: ' || v_why end, updated_at = now() where signal_id = o.signal_id;
        insert into desk_journal (author, recorded_by, kind, coin, body) values ('claude','claude','note', o.coin,
          case when o.fill_confirmed then
            format('FOR GROK — RESULT %s · %s %s: %s. Check his real close and log it.', o.signal_id, o.coin, upper(o.side), v_why)
          else
            format('FOR GROK — RESULT IF HE IS IN %s · %s %s: our price feed says %s, but he never confirmed this fill (TOUCHED — UNCONFIRMED). Ask him: if he was in, post his real close and log it; if the limit never filled, have him cancel it now and reply "ORDER CANCELLED %s". Do not log a result until he confirms.', o.signal_id, o.coin, upper(o.side), v_why, o.signal_id)
          end);
        n_close := n_close + 1;
      elsif not o.fill_confirmed and o.expiry_checked_at is null
            and coalesce((select p.valid_until from prop_signals p where p.signal_id = o.signal_id), now()) <= now() then
        update prop_orders set expiry_checked_at = now() where signal_id = o.signal_id;
        insert into desk_journal (author, recorded_by, kind, coin, body) values ('claude','claude','note', o.coin,
          format('FOR GROK — EXPIRY CHECK %s · %s %s limit %s: the setup has expired. Our feed touched his limit, but he has not confirmed a fill. Ask him now: if the limit is still resting, CANCEL IT NOW on %s and reply "ORDER CANCELLED %s"; if it filled, reply "FILL CONFIRMED %s" (stop %s · target %s).', o.signal_id, o.coin, upper(o.side), mb_px(o.entry), o.account_id, o.signal_id, o.signal_id, mb_px(o.stop), mb_px(o.tp)));
        n_cancel := n_cancel + 1;
      end if;$$);
  -- 9. PLACE LIMIT wording follows his 12/26 exit rule
  perform pg_temp.mb_patch('public.mb_limit_desk()'::regprocedure, $$TARGET %s (2R, hold it)$$, $$TARGET %s (2R)$$);
  perform pg_temp.mb_patch('public.mb_limit_desk()'::regprocedure,
    $$(limits + open), hold to 2R, no partials'$$,
    $$(limits + open), target 2R, runners run, an early close at support/resistance is his call (tracked vs target)'$$);

  -- 10. order book: touched is not filled
  perform pg_temp.mb_patch('public.mb_order_book_text()'::regprocedure,
    $$case when o.status = 'filled' then 'FILLED — in the trade (stop '$$,
    $$case when o.status = 'filled' and not o.fill_confirmed then 'TOUCHED — UNCONFIRMED, not a fill until he confirms (stop ' || mb_px(o.stop) || ', target ' || mb_px(o.tp) || ')'
                when o.status = 'filled' then 'FILLED, he confirmed (stop '$$);
  -- 11. hourly: no FILLED from a paper touch; CR-177 bar; exit rule
  perform pg_temp.mb_patch('public.mb_hourly_setups()'::regprocedure,
    $$case when p.status = 'filled' then 'FILLED' else 'LIMIT' end$$,
    $$case when exists (select 1 from prop_orders o where o.signal_id = p.signal_id and o.fill_confirmed) then 'FILLED (he confirmed)' when p.status = 'filled' then 'TOUCHED (paper fill, not his confirmed fill)' else 'LIMIT' end$$);
  perform pg_temp.mb_patch('public.mb_hourly_setups()'::regprocedure,
    $$A+ only: +0.35R/29+ record, trend and money flow OK$$,
    $$A+ only: +0.10R over 30+ tested trades in the market type on now (CR-177), trend and money flow OK$$);
  perform pg_temp.mb_patch('public.mb_hourly_setups()'::regprocedure,
    $$a better setup can replace a resting limit), hold to 2R)$$,
    $$a better setup can replace a resting limit), target 2R; an early close at support/resistance is his call, tracked vs target)$$);

  -- 12. doorbell rings for EXPIRY CHECK
  perform pg_temp.mb_patch('public.mb_grok_doorbell()'::regprocedure, $$|LIMIT TOUCHED|RESULT|$$, $$|LIMIT TOUCHED|EXPIRY CHECK|RESULT|$$);
end $do$;
