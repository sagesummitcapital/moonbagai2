-- 2026-12-13: Stavros "i have no open trades, clear xrp sui and avax".
-- The Breakout prop order book (prop_orders, read by mb_order_book_text / mb_limit_desk) still had XRP 0.806, SUI 0.6031
-- and AVAX 5.84 as 'filled' (3 of 3 slots used) although he closed all three by hand on 12/10 (~6:34 PM Phoenix) and the
-- trades rows were closed. Cause: mb_limit_desk only closes a filled order when price hits its stop or target, so a manual
-- close never freed the slot, and new PLACE LIMIT alerts were blocked for ~3 days.
-- Not the BloFin bridge: exec_orders has no placed rows and mb_exec_context shows nothing open.

-- 1) Close the three stale rows now.
update prop_orders po
   set status = 'closed',
       reason = format('closed by hand by Stavros 12/10 (trade %s, %sR) — row cleared 12/13', t.trade_id, t.r_multiple),
       updated_at = now()
  from trades t
 where po.signal_id in ('PS-261209-0400-XRP-LADDERS', 'PS-261209-0400-SUI-LADDERS', 'PS-261209-0000-AVAX-LADDERS')
   and po.status = 'filled'
   and t.prop_account_id = po.account_id and t.symbol = po.coin and t.direction = po.side and t.status = 'closed'
   and t.opened_at >= po.created_at - interval '1 day';

-- 2) From now on, closing a prop trade closes its order row.
create or replace function public.mb_prop_order_close_on_trade()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status = 'closed' and new.prop_account_id is not null and coalesce(old.status, '') <> 'closed' then
    update prop_orders po
       set status = 'closed',
           reason = format('trade %s closed (%sR)', new.trade_id, coalesce(new.r_multiple::text, '?')),
           updated_at = now()
     where po.status = 'filled'
       and po.account_id = new.prop_account_id
       and po.coin = new.symbol
       and po.side = new.direction
       and po.created_at <= coalesce(new.closed_at, now());
  end if;
  return new;
end $$;

drop trigger if exists trg_prop_order_close_on_trade on trades;
create trigger trg_prop_order_close_on_trade
  after insert or update of status on trades
  for each row execute function public.mb_prop_order_close_on_trade();

-- 3) Journal note.
insert into desk_journal (author, recorded_by, kind, body) values ('claude', 'claude', 'note',
  'FOR GROK — ORDER BOOK FIXED 12/13: Stavros has no open trades. The XRP 0.8060, SUI 0.6031 and AVAX 5.84 prop order rows '
  || '(PS-261209-0400-XRP-LADDERS, PS-261209-0400-SUI-LADDERS, PS-261209-0000-AVAX-LADDERS, BRK-PRO-10K-2) are now closed: he closed '
  || 'all three by hand on 12/10 around 6:34 PM Phoenix (+0.41R, +0.60R, +0.53R). The rows stayed "filled" because the order desk only '
  || 'closed an order on a stop or target hit, never on a manual close. Now closing a prop trade in the trades log closes its order row '
  || 'automatically. The book is empty (0 of 3 slots), so new PLACE LIMIT alerts can go out again. BloFin bridge was not involved: no open BloFin orders or positions.');
