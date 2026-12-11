-- Lab research only (no live effect): entry-depth probe for 4H swing-level limits, fill-realistic.
-- For every confirmed 4H swing high (short) / swing low (long) it places one limit per depth and records:
--   filled / ran_away (target price traded before the limit filled) / expired, and the R of filled trades.
-- depth = fraction of the stop distance the entry is moved TOWARD price (0 = at the level, 0.5 = halfway to the stop's mirror).
-- The stop stays at the same structural price (level +/- stop_pct), so a shallower entry carries a wider stop in % terms.
-- Fill realism: the limit counts as filled only if price trades THROUGH the entry by p_through (default 0.05%),
-- a bar that touches both entry and stop counts as a loss, fees+slippage 0.12% round trip are taken off R.
-- Regime: the coin's own 4H close vs its 300-bar (~50 day) average at placement.
create or replace function public.lab_depth_probe(p_asset text, p_depths numeric[] default array[0,0.15,0.3,0.5],
  p_n int default 3, p_stop numeric default 0.05, p_tp_r numeric default 2.0, p_valid int default 30, p_through numeric default 0.0005)
returns table(asset text, side text, depth numeric, placed_at timestamptz, regime text, outcome text, r numeric)
language plpgsql security definer set search_path to 'public' as $$
declare
  ts timestamptz[]; h numeric[]; l numeric[]; c numeric[];
  nb int; i int; k int; m int; j int; d numeric;
  lv numeric; st numeric; en numeric; tp numeric; risk numeric; sma numeric; s text; ismax boolean; ismin boolean;
  res text; rr numeric;
begin
  select array_agg(x.ts order by x.ts), array_agg(x.h order by x.ts), array_agg(x.l order by x.ts), array_agg(x.c order by x.ts)
    into ts, h, l, c from bt_candles x where x.asset = p_asset and x.tf = '4h';
  nb := coalesce(array_length(ts,1),0);
  if nb < 400 then return; end if;
  for i in 310 .. nb - p_n - 1 loop
    ismax := true; ismin := true;
    for m in i - p_n .. i + p_n loop
      if m <> i and h[m] >= h[i] then ismax := false; end if;
      if m <> i and l[m] <= l[i] then ismin := false; end if;
    end loop;
    continue when not ismax and not ismin;
    k := i + p_n;
    sma := 0; for m in k-299 .. k loop sma := sma + c[m]; end loop; sma := sma/300;
    foreach s in array array['long','short'] loop
      if s = 'long' and not ismin then continue; end if;
      if s = 'short' and not ismax then continue; end if;
      lv := case when s='long' then l[i] else h[i] end;
      if s='long' and c[k] <= lv then continue; end if;
      if s='short' and c[k] >= lv then continue; end if;
      st := case when s='long' then lv*(1-p_stop) else lv*(1+p_stop) end;
      foreach d in array p_depths loop
        en := case when s='long' then lv + d*(lv-st) else lv - d*(st-lv) end;
        -- a shallower entry already beyond price at placement is a market entry at the close: skip (not a limit)
        if (s='long' and c[k] <= en) or (s='short' and c[k] >= en) then continue; end if;
        risk := abs(en - st);
        tp := case when s='long' then en + p_tp_r*risk else en - p_tp_r*risk end;
        res := null; rr := null; j := null;
        for m in k+1 .. least(nb, k+p_valid) loop
          -- target traded before the order filled
          if (s='long' and h[m] >= tp and l[m] > en*(1-p_through)) or (s='short' and l[m] <= tp and h[m] < en*(1+p_through)) then res := 'ran_away'; exit; end if;
          if (s='long' and l[m] <= en*(1-p_through)) or (s='short' and h[m] >= en*(1+p_through)) then j := m; exit; end if;
        end loop;
        if res is null and j is null then
          if k + p_valid > nb then continue; end if;
          res := 'expired';
        end if;
        if j is not null then
          for m in j .. least(nb, j+300) loop
            if (s='long' and l[m] <= st) or (s='short' and h[m] >= st) then res := 'stop'; rr := -1; exit; end if;
            if m > j and ((s='long' and h[m] >= tp) or (s='short' and l[m] <= tp)) then res := 'target'; rr := p_tp_r; exit; end if;
          end loop;
          if res is null then
            if j + 300 > nb then continue; end if;
            m := j + 300; res := 'timeout';
            rr := case when s='long' then (c[m]-en)/risk else (en-c[m])/risk end;
          end if;
          rr := rr - 0.0012*en/risk;
        end if;
        asset := p_asset; side := s; depth := d; placed_at := ts[k];
        regime := case when c[k] > sma then 'up' else 'down' end; outcome := res; r := round(rr,3);
        return next;
      end loop;
    end loop;
  end loop;
end $$;
revoke all on function public.lab_depth_probe(text, numeric[], int, numeric, numeric, int, numeric) from public, anon, authenticated;
