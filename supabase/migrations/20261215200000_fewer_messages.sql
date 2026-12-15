-- Stavros 12/15 "yes to 1-3", item 3 (CR-161): fewer messages. He gets a 7 AM card plus trade-flow alerts only:
-- PLACE LIMIT / A+ SETUP (OVER YOUR LIMIT) · SWAP · CANCEL NOW / WITHDRAWN · FILLED / LIMIT TRADED / RESULT · risk (RULE BREAK,
-- NOT RELAYED YET, watchdog). Background notes are still written (for the daily R review) but re-labelled "LOG ONLY" so Grok
-- does not pass them on and the doorbell does not ring. Nothing is deleted; drop the trigger to undo.
create or replace function public.mb_journal_quiet() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if new.author = 'claude' and new.body ~ '^FOR GROK — (PROP TRADE|SAME TRADE|INVALIDATION CHECK|PROP ENGINE DAILY|FILTER UPDATE|PAPER FORWARD TEST|HOURLY SETUPS)'
     -- the hourly setups note stays once a day: the 7 AM Phoenix card (14:00 UTC)
     and not (new.body ~ '^FOR GROK — HOURLY SETUPS' and extract(hour from now() at time zone 'America/Phoenix') = 7) then
    new.body := 'LOG ONLY (do not relay to Stavros) — ' || substr(new.body, length('FOR GROK — ') + 1);
  end if;
  return new;
end $$;
drop trigger if exists trg_journal_quiet on public.desk_journal;
create trigger trg_journal_quiet before insert on public.desk_journal for each row execute function public.mb_journal_quiet();

-- doorbell: also ring for over-limit A+ setups, limits that traded without a confirmed placement, swaps and withdrawals
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_grok_doorbell'::regproc);
  v_new := replace(v_def, $o$'^FOR GROK — (PLACE LIMIT|CANCEL NOW|FILLED|RESULT|NOT RELAYED YET)'$o$,
                          $n$'^FOR GROK — (PLACE LIMIT|A\+ SETUP \(OVER YOUR LIMIT\)|SWAP|CANCEL NOW|WITHDRAWN|FILLED|LIMIT TRADED|RESULT|NOT RELAYED YET)'$n$);
  if v_new = v_def then raise exception 'patch failed: doorbell'; end if;
  execute v_new;
end $$;

-- the 4H "already sent" count must still see PROP TRADE notes after they are re-labelled
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_trades_sent_this_4h'::regproc);
  v_new := replace(v_def, $o$(body like 'FOR GROK — PROP TRADE %' or$o$, $n$(body like 'FOR GROK — PROP TRADE %' or body like 'LOG ONLY (do not relay to Stavros) — PROP TRADE %' or$n$);
  if v_new = v_def then raise exception 'patch failed: sent_this_4h'; end if;
  execute v_new;
end $$;
