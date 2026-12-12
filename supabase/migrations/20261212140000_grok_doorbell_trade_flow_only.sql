-- CR-142 made permanent (Stavros, 2026-12-12): the Grok doorbell rings ONLY for trade-flow notes.
-- The 12-11 version had a quiet period that ended 2026-12-11 23:04 UTC (4:04 PM Phoenix); after it every
-- FOR GROK note (HOURLY SETUPS each hour, daily cards, filter updates, replies) rang the webhook again,
-- which burned Grok's weekly usage overnight. No expiry now.
-- Rings for: PLACE LIMIT, CANCEL NOW, FILLED, RESULT, NOT RELAYED YET, the hourly watchdog, RULE BREAK.
-- Everything else stays in the desk journal for Grok to pull, without a webhook call.

create or replace function public.mb_grok_doorbell()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare c record; k text; v_flow boolean;
begin
  v_flow := new.author = 'claude' and (new.body ~ '^FOR GROK — (PLACE LIMIT|CANCEL NOW|FILLED|RESULT|NOT RELAYED YET)'
            or new.body like 'FOR GROK + STAVROS — hourly watchdog%' or new.body like '%RULE BREAK%');
  if not v_flow then return new; end if;  -- CR-142: trade flow only, permanent
  for c in select * from grok_webhook_config where active order by id loop
    select decrypted_secret into k from vault.decrypted_secrets where name = c.vault_key limit 1;
    continue when k is null;
    if c.scope in ('for_grok', 'all_notes') then
      perform net.http_post(url := c.url,
        body := jsonb_build_object('event', 'desk_journal_note', 'id', new.id, 'author', new.author, 'prefix', left(split_part(new.body, E'\n', 1), 160)),
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k), timeout_milliseconds := 5000);
    end if;
  end loop;
  return new;
exception when others then return new;
end $function$;
