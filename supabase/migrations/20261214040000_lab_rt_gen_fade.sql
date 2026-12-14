-- Lab only. Generator for the "isolated move fade" family (Stavros 2026-12-14:
-- "if btc doesnt move much and a coin has a big move it likely will retrace").
-- Event: coin 24h close-to-close move >= p_move (either direction) while BTC's
-- 24h move is within +/- p_btc. One event per coin per 24h.
-- p_mode 'now'     : fade at the event bar close, stop beyond the 24h extreme + 0.25 ATR.
-- p_mode 'confirm' : wait up to 6 bars for a rejection bar (pump: close below the prior
--                    bar's low; dump: close above the prior bar's high), fade at that close,
--                    stop beyond the extreme of the whole move + 0.1 ATR.
-- Target 2R (same shape as the random baseline), timeout after p_hold bars.
-- Writes into lab_rt_signals; grade with lab_rt_sim and lab_gate as usual.
create or replace function public.lab_rt_gen_fade(p_run text, p_key text, p_asset text,
  p_move numeric default 0.15, p_btc numeric default 0.02, p_hold int default 18, p_mode text default 'confirm')
returns integer language plpgsql security definer set search_path to 'public' as $$
declare ts timestamptz[]; h numeric[]; l numeric[]; c numeric[]; bc numeric[]; n int; i int; j int; k int;
  atr numeric; r numeric; br numeric; d int; ext numeric; st numeric; u numeric; e numeric;
  cool int := 0; added int := 0;
begin
  select array_agg(x.ts order by x.ts), array_agg(x.h order by x.ts), array_agg(x.l order by x.ts),
         array_agg(x.c order by x.ts), array_agg(b.c order by x.ts)
    into ts, h, l, c, bc
    from lab_rt_bars(p_asset, '4h') x left join lab_rt_bars('BTC', '4h') b on b.ts = x.ts;
  n := coalesce(array_length(ts, 1), 0);
  i := 16;
  while i <= n loop
    if i <= cool or bc[i] is null or bc[i - 6] is null then i := i + 1; continue; end if;
    r := c[i] / c[i - 6] - 1; br := bc[i] / bc[i - 6] - 1;
    if abs(r) < p_move or abs(br) >= p_btc then i := i + 1; continue; end if;
    d := case when r > 0 then -1 else 1 end;               -- trade direction: against the move
    atr := 0; for j in i - 14 .. i - 1 loop atr := atr + (h[j] - l[j]); end loop; atr := atr / 14;
    ext := null; for j in i - 5 .. i loop ext := case when d = -1 then greatest(coalesce(ext, h[j]), h[j]) else least(coalesce(ext, l[j]), l[j]) end; end loop;
    cool := i + 6;
    k := null;
    if p_mode = 'now' then
      k := i; st := ext - d * 0.25 * atr;
    else
      for j in i + 1 .. least(i + 6, n) loop
        ext := case when d = -1 then greatest(ext, h[j]) else least(ext, l[j]) end;
        if (d = -1 and c[j] < l[j - 1]) or (d = 1 and c[j] > h[j - 1]) then k := j; exit; end if;
      end loop;
      if k is not null then st := ext - d * 0.1 * atr; end if;
    end if;
    if k is not null then
      e := c[k]; u := abs(e - st);
      if u / e between 0.005 and 0.30 and sign(e - st) = d then
        insert into lab_rt_signals (run_key, strategy_key, asset, tf, side, placed_at, entry, stop, tp, valid_bars, hold_bars)
        values (p_run, p_key, p_asset, '4h', case when d = 1 then 'long' else 'short' end, ts[k], e, st, e + d * 2 * u, 1, p_hold);
        added := added + 1;
      end if;
      cool := greatest(cool, k + 1);
    end if;
    i := i + 1;
  end loop;
  return added;
end $$;
revoke all on function public.lab_rt_gen_fade(text, text, text, numeric, numeric, int, text) from public, anon, authenticated;
