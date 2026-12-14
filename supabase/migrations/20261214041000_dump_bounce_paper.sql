-- 2026-12-14: "dump_bounce_4h" paper candidate (journal: isolated-move fade study).
-- Lab run rt:fade_any:longs PASSED lab_gate (221 fills, +0.156R net, t 2.77 vs 1.89 needed after 6 variants,
-- bootstrap 5th pct +0.067R, 5 of 6 folds positive, beats random entries by +0.21R, 2x costs +0.145R).
-- Caveat recorded: edge concentrated in 2024 (+0.37R/94); 2025 -0.07R/77, 2026 +0.04R/40.
-- Registered as paper, then demoted to lab-only tracking (see the update at the bottom).
-- The user's original idea (fade isolated 15% moves while BTC is quiet) FAILED: rt:fade_iso:confirm.

-- Same as mb_ps_add but allows stops up to 30% away (this setup's stop sits under the whole dump).
create or replace function public.mb_ps_add_wide(p_strategy text, p_coin text, p_side text, p_bar timestamptz, p_tf text,
  p_entry numeric, p_stop numeric, p_reason text, p_backtest boolean)
returns text language plpgsql set search_path to 'public' as $$
declare v_sig timestamptz := p_bar + mb_tf_iv(p_tf); v_dir int := case when p_side = 'long' then 1 else -1 end; v_unit numeric := abs(p_entry - p_stop);
  v_id text; v_tsb int;
begin
  if v_unit <= 0 or v_unit / p_entry < 0.005 or v_unit / p_entry > 0.30 then return null; end if;
  if (v_dir = 1 and p_stop >= p_entry) or (v_dir = -1 and p_stop <= p_entry) then return null; end if;
  select time_stop_bars into v_tsb from prop_strategies where strategy_key = p_strategy;
  v_id := 'PS-' || to_char(v_sig at time zone 'utc', 'YYMMDD-HH24MI') || '-' || p_coin || '-' || upper(left(replace(p_strategy, '_', ''), 6)) || upper(left(p_side, 1));
  insert into prop_signals (signal_id, strategy_key, coin, side, bar_ts, signal_at, entry, stop, tp, valid_until, time_stop_at, is_backtest, reasoning)
  values (v_id, p_strategy, p_coin, p_side, p_bar, v_sig, round(p_entry, 8), round(p_stop, 8), round(p_entry + v_dir * 2 * v_unit, 8),
          v_sig + mb_tf_iv(p_tf), v_sig + v_tsb * mb_tf_iv(p_tf), p_backtest, p_reason)
  on conflict (strategy_key, coin, side, bar_ts) do nothing;
  return v_id;
end $$;

-- Live mirror of lab_rt_gen_fade(mode 'confirm', any BTC, long side only).
create or replace function public.mb_ps_scan_bounce(p_coin text, p_since timestamptz, p_backtest boolean)
returns integer language plpgsql set search_path to 'public' as $$
declare ts timestamptz[]; h numeric[]; l numeric[]; c numeric[]; n int; i int; j int; k int; atr numeric; ext numeric; st numeric;
  cool int := 0; added int := 0;
begin
  select array_agg(x.ts order by x.ts), array_agg(x.h order by x.ts), array_agg(x.l order by x.ts), array_agg(x.c order by x.ts)
    into ts, h, l, c from candles x where x.asset = p_coin and x.tf = '4h' and x.ts + interval '4 hours' <= now();
  n := coalesce(array_length(ts, 1), 0);
  i := 16;
  while i <= n loop
    if i <= cool or c[i] / c[i - 6] - 1 > -0.15 then i := i + 1; continue; end if;
    atr := 0; for j in i - 14 .. i - 1 loop atr := atr + (h[j] - l[j]); end loop; atr := atr / 14;
    ext := null; for j in i - 5 .. i loop ext := least(coalesce(ext, l[j]), l[j]); end loop;
    cool := i + 6; k := null;
    for j in i + 1 .. least(i + 6, n) loop
      ext := least(ext, l[j]);
      if c[j] > h[j - 1] then k := j; exit; end if;
    end loop;
    if k is not null then
      st := ext - 0.1 * atr;
      if ts[k] >= p_since or p_backtest then
        perform mb_ps_add_wide('dump_bounce_4h', p_coin, 'long', ts[k], '4h', c[k], st,
          format('%s fell %s%% in 24h; first 4H close back above the prior candle high. Stop under the low of the drop.', p_coin, round((c[i] / c[i - 6] - 1) * -100, 1)), p_backtest);
        added := added + 1;
      end if;
      cool := greatest(cool, k + 1);
    end if;
    i := i + 1;
  end loop;
  return added;
end $$;

create or replace function public.mb_ps_scan_bounce_all()
returns integer language plpgsql set search_path to 'public' as $$
declare c text; n int := 0;
begin
  for c in select unnest(coins) from prop_strategies where strategy_key = 'dump_bounce_4h' and status <> 'off' loop
    n := n + coalesce(mb_ps_scan_bounce(c, now() - interval '12 hours', false), 0);
  end loop;
  return n;
end $$;

insert into prop_strategies (strategy_key, name, how, tf, coins, status, lab_only, time_stop_bars, status_reason, updated_at, source_cr,
  rt_run, rt_verdict, rt_n, rt_avg_r, rt_oos_avg_r, rt_at, validation, validation_at)
values ('dump_bounce_4h', '4H bounce after a 15% dump',
  'A coin falls 15%+ in 24h (4H closes). Within the next 6 candles, the first 4H close above the prior candle''s high is the long entry; stop 0.1 ATR under the lowest low of the drop; target 2R; out after 18 candles (3 days).',
  '4h', array['AAVE','APT','ARB','AVAX','BCH','BNB','DOGE','DOT','ENA','ETH','HYPE','INJ','LINK','LTC','NEAR','OP','SEI','SOL','SUI','TIA','UNI','XRP','ZEC'],
  'paper', false, 18, 'New 2026-12-14 from the isolated-move study. Lab gate pass (+0.16R/221, 2023-2026) but weak since 2025 (about flat). Paper until forward trades prove it.',
  now(), 'journal 2026-12-14 fade study', 'rt:fade_any:longs', 'pass', 221, 0.156, 0.368, now(), 'backtest_pass', now())
on conflict (strategy_key) do nothing;

insert into strategy_public (strategy_key, match_label, public_name, summary, detail, family, timeframe, markets, direction, typical_hold, show)
values ('dump_bounce_4h', '4H bounce after a 15% dump', 'Capitulation bounce · 4H', 'Buys the first sign of a turn after a sharp sell-off.',
  'After a coin has a violent drop, waits for buyers to show up on the 4H chart before stepping in, with the risk set below the low of the drop.',
  'mean_reversion', '4h', 'Major alts', 'long', '1 to 3 days', true)
on conflict (strategy_key) do nothing;

select cron.schedule('ps_scan_bounce', '9 0,4,8,12,16,20 * * *', 'select public.mb_ps_scan_bounce_all()');

-- Applied right after: the per-trade gate pass does not survive a per-day independence check
-- (signals cluster on market-wide crash days: 62 independent days, -0.01R per day, t -0.11;
-- isolated dumps -0.11R/51). Keep it as lab tracking only: never sent, never auto-promoted, not public.
update prop_strategies set lab_only = true, rt_verdict = 'fail', validation = 'research', validation_at = now(), updated_at = now(),
  status_reason = 'Lab tracking only (never sent, never auto-promoted). lab_gate passed per trade (+0.16R/221), but signals cluster on market-wide crash days: averaged per day (62 independent days) it is -0.01R, t -0.11. Isolated dumps (fewer than 3 coins that day) -0.11R/51. Not an edge yet.'
 where strategy_key = 'dump_bounce_4h';
update strategy_public set show = false, updated_at = now() where strategy_key = 'dump_bounce_4h';
