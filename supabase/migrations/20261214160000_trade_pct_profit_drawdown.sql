-- Stavros 2026-12-14: "i think we should track %profit and %drawdown" (like his other tool's Running Trades:
-- entry, SL, Profit %, Drawdown %). Every Moonbag trade (prop_signals) now carries, as % of the entry price:
--   pnl_pct  — where it stands now (open: vs the latest 15m price) or where it closed (exit price). Signed.
--   mfe_pct  — best move in its favour since the fill ("profit").
--   mae_pct  — worst move against it since the fill ("drawdown"), capped at the stop (a stopped trade = stop distance).
-- Kept live by mb_ps_resolve, which already runs on every open trade every 15 minutes. Backfilled for past fills.

alter table public.prop_signals
  add column if not exists pnl_pct numeric,
  add column if not exists mfe_pct numeric,
  add column if not exists mae_pct numeric;

do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_ps_resolve'::regproc);
  v_new := replace(v_def, 'v_mfe numeric := 0;', 'v_mfe numeric := 0; v_mae numeric := 0;');
  v_new := replace(v_new,
    'v_mfe := greatest(v_mfe, (case when v_dir = 1 then b.h - s.entry else s.entry - b.l end) / v_unit);',
    'v_mfe := greatest(v_mfe, (case when v_dir = 1 then b.h - s.entry else s.entry - b.l end) / v_unit);
      v_mae := greatest(v_mae, least(1, (case when v_dir = 1 then s.entry - b.l else b.h - s.entry end) / v_unit));');
  v_new := replace(v_new,
    'mfe_r = round(greatest(coalesce(s.mfe_r, 0), v_mfe), 2) where signal_id = p_id;',
    'mfe_r = round(greatest(coalesce(s.mfe_r, 0), v_mfe), 2),
    mfe_pct = case when s.filled_at is not null then round(greatest(coalesce(s.mfe_pct, 0), v_mfe * v_unit / s.entry * 100), 2) end,
    mae_pct = case when s.filled_at is not null then round(greatest(coalesce(s.mae_pct, 0), case when s.status = ''lost'' then 1 else v_mae end * v_unit / s.entry * 100), 2) end,
    pnl_pct = case when s.status in (''won'', ''lost'', ''timeout'') then round(v_dir * (s.exit_px - s.entry) / s.entry * 100, 2)
                   when s.status = ''filled'' then round(v_dir * ((select c.c from candles c where c.asset = s.coin and c.tf = ''15m'' order by c.ts desc limit 1) - s.entry) / s.entry * 100, 2) end
    where signal_id = p_id;');
  if v_new not like '%v_mae := greatest%' or v_new not like '%pnl_pct = case%' or v_new not like '%v_mae numeric := 0%' then
    raise exception 'patch failed: mb_ps_resolve';
  end if;
  execute v_new;

  v_def := pg_get_functiondef('public.mb_setups_page'::regproc);
  v_new := replace(v_def, 'p.status, p.r_net, p.mfe_r, p.exit_at, p.taken_trade_id', 'p.status, p.r_net, p.mfe_r, p.pnl_pct, p.mfe_pct, p.mae_pct, p.exit_at, p.taken_trade_id');
  if v_new = v_def then raise exception 'patch failed: mb_setups_page ledger'; end if;
  execute v_new;
end $$;

-- Backfill every past fill from 15m candles (4h where 15m is missing).
with t as (
  select p.signal_id, p.coin, p.entry, p.stop, p.status, p.exit_px, p.filled_at,
         coalesce(p.exit_at, now()) until, case when p.side = 'long' then 1 else -1 end d, abs(p.entry - p.stop) u
    from prop_signals p where not p.is_backtest and p.filled_at is not null),
m as (
  select t.signal_id,
         coalesce(x15.hi, x4.hi) hi, coalesce(x15.lo, x4.lo) lo,
         (select c.c from candles c where c.asset = t.coin and c.tf = '15m' order by c.ts desc limit 1) px
    from t
    left join lateral (select max(h) hi, min(l) lo from candles c where c.asset = t.coin and c.tf = '15m' and c.ts > t.filled_at and c.ts <= t.until having count(*) > 0) x15 on true
    left join lateral (select max(h) hi, min(l) lo from candles c where c.asset = t.coin and c.tf = '4h' and c.ts > t.filled_at and c.ts <= t.until having count(*) > 0) x4 on true)
update prop_signals p set
  mfe_pct = case when m.hi is null then null else round(greatest(0, case when t.d = 1 then m.hi - t.entry else t.entry - m.lo end) / t.entry * 100, 2) end,
  mae_pct = case when m.hi is null and t.status <> 'lost' then null else round(case when t.status = 'lost' then t.u else least(t.u, greatest(0, case when t.d = 1 then t.entry - m.lo else m.hi - t.entry end)) end / t.entry * 100, 2) end,
  pnl_pct = case when t.status in ('won', 'lost', 'timeout') then round(t.d * (t.exit_px - t.entry) / t.entry * 100, 2)
                 when t.status = 'filled' then round(t.d * (m.px - t.entry) / t.entry * 100, 2) end
  from t join m using (signal_id)
 where p.signal_id = t.signal_id;

-- Grok's watch list (open trades) carries the same numbers.
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.mb_ps_watchlist'::regproc);
  v_new := replace(v_def, '''status'', status, ''valid_until'', valid_until))',
                          '''status'', status, ''valid_until'', valid_until, ''pnl_pct'', pnl_pct, ''profit_pct'', mfe_pct, ''drawdown_pct'', mae_pct))');
  if v_new = v_def then raise exception 'patch failed: mb_ps_watchlist'; end if;
  execute v_new;
end $$;
