-- Paid-access launch, phase 1b: the member-safe data layer. docs/PRODUCT_LAUNCH_SPEC.md §5 and §7.
--
--   pub_today(tier)    market read, BTC card, per-asset nearest levels, live setups, locked counts
--   pub_levels(tier)   levels board per asset, grouped Crypto / Stocks / Gold
--   pub_setups(tier)   setups: plan fields only (no sizing, accounts, notes, venues)
--   pub_scorecard()    the public track record, same for every tier
--
-- Rules baked in here, not in the page:
--   * tier 'pro' gets everything live. Tier 'free' gets BTC live and every other asset as it stood
--     24 hours ago (levels row computed at least 24h ago, price from the candle 24h ago, setups only
--     once they are 24h old and shown with the status they had 24h ago). Delayed items carry delayed:true.
--   * Reads only market data and the two setup streams (prop_signals sent by the engine, and the graded
--     A/A+ level limits in limit_orders). Never trades, balances, accounts, journals, mentors, X posts,
--     BloFin sync, risk settings, sizing, notes or the owner's own plans (my_plans).
--   * Every stored string passes through pub_clean() (mirror of clean() in lib/moonbag/site.ts).
--   * Service role only, like everything else in public.

-- Strings ------------------------------------------------------------------------------------------

create or replace function public.pub_clean(s text) returns text
language sql immutable set search_path = public as $$
  select case when s is null then null else
    btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(s,
      '\s*\((Woods|Eliz)\)', '', 'gi'),
      'Woods/Eliz|Eliz/Woods', 'market', 'gi'),
      'WoodsBot', 'RSI bot', 'gi'),
      '\mwoods[_ ]machine\M', 'sweep engine', 'gi'),
      '\mwoods[_ ]limit\M', 'sweep limit', 'gi'),
      '\mWoods(''s)?\M', 'sweep', 'gi'),
      '\mEliz(''s)?\M', 'macro', 'gi'),
      '\m(her|his) (buy|sell) zone\M', 'the \2 zone', 'gi'),
      '\s*\(?\m(desk )?journal #[0-9#/ ,-]+\)?', '', 'gi'),
      '\mStavros(''s)?\M', 'the desk', 'gi'),
      '\s{2,}', ' ', 'g'))
  end
$$;

-- BTCUSDT, 1000PEPE-USDT ... -> BTC, PEPE
create or replace function public.pub_sym(s text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(mb_base_symbol(s), '^1000', '')
$$;

create or replace function public.pub_group(s text) returns text
language sql immutable set search_path = public as $$
  select case
    when pub_sym(s) in ('XAU', 'GOLD') then 'Gold'
    when pub_sym(s) in ('SPY', 'QQQ', 'GLD', 'SLV', 'TSLA', 'NVDA', 'PLTR', 'AMZN', 'MSFT', 'GOOG', 'GOOGL', 'AAPL', 'META', 'IWM', 'DIA') then 'Stocks'
    else 'Crypto' end
$$;

-- Level-limit stream: level_kind -> public strategy name (no mentor names, no owner references).
create or replace function public.pub_level_strategy(k text) returns text
language sql immutable set search_path = public as $$
  select case
    when k = 'swing_4h' then '4H swing level limit'
    when k like 'fib%' then 'Fib 0.75 retrace limit'
    when k in ('pdh', 'pdl') then 'Prior day high/low limit'
    when k like 'woods%' then 'Sweep plan limit'
    when k in ('monthly_low', 'weekly_low', 'oct_low') then 'Weekly map limit'
    else 'Level limit' end
$$;

-- One asset's levels as of a moment ---------------------------------------------------------------

create or replace function public.pub_asset_levels(p_asset text, p_at timestamptz, p_delayed boolean)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  r mb_levels;
  v_px numeric; v_px_at timestamptz; v_prev numeric;
  v_ladder jsonb; v_above jsonb; v_below jsonb; v_at text; v_status text;
begin
  select * into r from mb_levels l
   where l.asset = p_asset and l.computed_at <= p_at
   order by l.day desc, l.computed_at desc limit 1;
  if not found then return null; end if;

  select x.c * r.scale, x.ts + interval '15 minutes' into v_px, v_px_at
    from candles x where x.asset = r.candle_asset and x.tf = '15m' and x.ts <= p_at - interval '15 minutes'
   order by x.ts desc limit 1;
  if v_px is null then v_px := r.last_close; v_px_at := r.last_bar + interval '4 hours'; end if;

  select x.c * r.scale into v_prev from candles x
   where x.asset = r.candle_asset and x.tf = '4h' and x.ts <= p_at - interval '24 hours'
   order by x.ts desc limit 1;

  with lv as (
    select l.value::numeric px,
      case l.key
        when 'mo' then 'Monthly open' || case when not r.levels ? 'pmc' then ' (= prior month close)' else '' end
        when 'pmo' then 'Prior month open' when 'pmc' then 'Prior month close'
        when 'mon_h' then 'Monday high' when 'mon_l' then 'Monday low'
        when 'pdh' then 'Prior day high' when 'pdl' then 'Prior day low'
        when 'wo' then 'Weekly open' when 'pwh' then 'Prior week high' when 'pwl' then 'Prior week low'
        when 'sup' then 'Range low (' || coalesce(r.levels ->> 'range_src', '4h range') || ')'
        when 'res' then 'Range high (' || coalesce(r.levels ->> 'range_src', '4h range') || ')'
        when 'flip' then 'Bias flip (4h close above)'
      end label,
      case when l.key in ('sup', 'res', 'flip') then 'moonbag' else 'time' end src
    from jsonb_each_text(r.levels - 'range_src' - 'flip_lo' - 'flip_mine') l
    where l.value ~ '^-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?$'
  )
  select jsonb_agg(jsonb_build_object('label', label, 'px', px, 'dist_pct', round((px - v_px) / nullif(v_px, 0) * 100, 2), 'src', src) order by px desc)
    into v_ladder from lv where label is not null;

  select jsonb_agg(e order by (e ->> 'px')::numeric) into v_above
    from (select e from jsonb_array_elements(coalesce(v_ladder, '[]')) e where (e ->> 'px')::numeric > v_px order by (e ->> 'px')::numeric limit 2) a;
  select jsonb_agg(e order by (e ->> 'px')::numeric desc) into v_below
    from (select e from jsonb_array_elements(coalesce(v_ladder, '[]')) e where (e ->> 'px')::numeric <= v_px order by (e ->> 'px')::numeric desc limit 2) b;
  select e ->> 'label' into v_at from jsonb_array_elements(coalesce(v_ladder, '[]')) e
   where abs((e ->> 'px')::numeric - v_px) <= 0.5 * r.atr_4h order by abs((e ->> 'px')::numeric - v_px) limit 1;

  v_status := case
    when r.trigger is not null and (r.trigger ->> 'bar')::timestamptz > p_at - interval '8 hours'
         and abs(v_px - (r.trigger ->> 'px')::numeric) <= r.atr_4h
         and case when r.trigger ->> 'side' = 'long' then v_px > (r.trigger ->> 'px')::numeric else v_px < (r.trigger ->> 'px')::numeric end
      then 'TRIGGERED'
    when v_at is not null then 'AT LEVEL'
    else 'WAIT' end;

  return jsonb_build_object(
    'asset', pub_sym(r.asset), 'group', pub_group(r.asset), 'tv_symbol', r.tv_symbol,
    'price', v_px, 'price_at', v_px_at, 'chg_24h', round((v_px / nullif(v_prev, 0) - 1) * 100, 2),
    'levels_day', r.day, 'levels_at', r.computed_at,
    'ladder', coalesce(v_ladder, '[]'), 'above', coalesce(v_above, '[]'), 'below', coalesce(v_below, '[]'),
    'at_level', v_at, 'status', v_status,
    'trigger', case when v_status = 'TRIGGERED' then jsonb_build_object('side', r.trigger ->> 'side', 'px', (r.trigger ->> 'px')::numeric) end,
    'delayed', p_delayed);
end $$;

-- Levels board --------------------------------------------------------------------------------------

create or replace function public.pub_levels(p_tier text) returns jsonb
language plpgsql stable set search_path = public as $$
declare v_cut timestamptz := now() - interval '24 hours'; v_rows jsonb;
begin
  if p_tier is null or p_tier not in ('free', 'pro') then raise exception 'pub_levels: tier must be free or pro'; end if;

  select jsonb_agg(x.j order by x.sec, x.pos) into v_rows from (
    select c.sec, c.pos,
           pub_asset_levels(c.asset,
             case when p_tier = 'free' and pub_sym(c.asset) <> 'BTC' then v_cut else now() end,
             p_tier = 'free' and pub_sym(c.asset) <> 'BTC') || jsonb_build_object('section', c.section) j
      from mb_levels c
     where c.day = (select max(day) from mb_levels) and c.sec < 9) x
   where x.j ? 'asset';

  return jsonb_build_object(
    'as_of', now(), 'tier', p_tier,
    'delay_hours', case when p_tier = 'free' then 24 else 0 end,
    'groups', jsonb_build_object(
      'Crypto', coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(v_rows, '[]')) e where e ->> 'group' = 'Crypto'), '[]'),
      'Stocks', coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(v_rows, '[]')) e where e ->> 'group' = 'Stocks'), '[]'),
      'Gold',   coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(v_rows, '[]')) e where e ->> 'group' = 'Gold'), '[]')),
    'notes', jsonb_build_object(
      'Stocks', 'Levels and market read. No stock trade signals yet.',
      'Gold', 'Gold levels arrive with the markets update.'));
end $$;

-- Setups: both streams in one shape -----------------------------------------------------------------
-- status: working | filled | target | stop | breakeven | time_exit | missed (target before fill) | expired | cancelled

create or replace function public.pub_setup_rows(p_at timestamptz)
returns table (id text, stream text, symbol text, grp text, direction text, grade text, strategy text, strategy_status text,
               entry numeric, stop numeric, tp1 numeric, tp2 numeric, plan_r numeric,
               reasoning text, bull_case text, bear_case text, invalid_if text,
               status text, outcome_r numeric, created_at timestamptz, expires_at timestamptz, filled_at timestamptz, resolved_at timestamptz)
language sql stable set search_path = public as $$
  -- Engine signals that were actually sent (pushed). Unsent signals are lab-only and never appear here.
  select p.signal_id, 'signal', pub_sym(p.coin), pub_group(p.coin), p.side, coalesce(p.grade, 'A'), pub_clean(g.name),
         case g.status when 'live' then 'live' when 'paper' then 'testing' else 'retired' end,
         p.entry, p.stop, p.tp, null::numeric, round(abs(p.tp - p.entry) / nullif(abs(p.entry - p.stop), 0), 2),
         pub_clean(p.reasoning), null, null, null,
         case
           when p.exit_at is not null and p.exit_at <= p_at then case p.status when 'won' then 'target' when 'lost' then 'stop' when 'timeout' then 'time_exit' else p.status end
           when p.status = 'ran_away' and coalesce(p.valid_until, p.signal_at) <= p_at then 'missed'
           when p.status = 'expired' and coalesce(p.valid_until, p.signal_at) <= p_at then 'expired'
           when p.filled_at is not null and p.filled_at <= p_at then 'filled'
           else 'working' end,
         case when p.exit_at <= p_at then round(p.r_net, 2) end,
         p.signal_at, p.valid_until, case when p.filled_at <= p_at then p.filled_at end,
         case when p.exit_at <= p_at then p.exit_at end
    from prop_signals p join prop_strategies g using (strategy_key)
   where p.pushed and not p.is_backtest and p.strategy_key <> 'my_plans' and p.signal_at <= p_at
  union all
  -- Graded A / A+ level limits from the setup engine (source claude). Owner-placed orders are excluded.
  select o.limit_id, 'level', pub_sym(o.symbol), pub_group(o.symbol), o.direction, o.grade, pub_level_strategy(o.level_kind),
         -- a level kind still producing setups this week is live, otherwise retired
         case when exists (select 1 from limit_orders x where x.source = 'claude' and x.level_kind = o.level_kind
                            and x.created_at > now() - interval '7 days') then 'live' else 'retired' end,
         o.limit_price, o.stop, o.tp1, o.tp2, o.plan_r,
         case when o.level_kind in ('swing_4h', 'pdh', 'pdl') or o.level_kind like 'fib%' then pub_clean(o.reasoning)
              else format('%s %s limit at %s, stop %s, first target %s.', pub_sym(o.symbol), o.direction, o.limit_price, o.stop, o.tp1) end,
         pub_clean(o.bull_case), pub_clean(o.bear_case), pub_clean(o.invalid_if),
         case
           when o.resolved_at is not null and o.resolved_at <= p_at then case
             when o.outcome = 'target' then 'target' when o.outcome = 'stop' then 'stop' when o.outcome = 'be' then 'breakeven'
             when o.outcome = 'target_first' then 'missed' when o.outcome = 'unfilled' or o.status = 'expired' then 'expired'
             else 'cancelled' end
           when o.status = 'expired' and coalesce(o.expires_at, o.updated_at) <= p_at then 'expired'
           when o.status = 'cancelled' and o.updated_at <= p_at then case when o.outcome = 'target_first' then 'missed' else 'cancelled' end
           when o.filled_at is not null and o.filled_at <= p_at then 'filled'
           else 'working' end,
         case when o.resolved_at <= p_at and o.status = 'closed' then round(o.outcome_r, 2) end,
         o.created_at, o.expires_at, case when o.filled_at <= p_at then o.filled_at end,
         case when o.resolved_at <= p_at then o.resolved_at end
    from limit_orders o
   where o.source = 'claude' and o.grade in ('A', 'A+') and o.created_at <= p_at
$$;

create or replace function public.pub_setups(p_tier text) returns jsonb
language plpgsql stable set search_path = public as $$
declare v_cut timestamptz := now() - interval '24 hours';
begin
  if p_tier is null or p_tier not in ('free', 'pro') then raise exception 'pub_setups: tier must be free or pro'; end if;

  return (with s as (
      -- live view: pro everything, free only BTC
      select r.*, false delayed from pub_setup_rows(now()) r where p_tier = 'pro' or r.symbol = 'BTC'
      union all
      -- delayed view for free: non-BTC as it stood 24h ago
      select r.*, true from pub_setup_rows(v_cut) r where p_tier = 'free' and r.symbol <> 'BTC'
    ), j as (
      select s.*, jsonb_build_object('id', s.id, 'stream', s.stream, 'symbol', s.symbol, 'group', s.grp, 'direction', s.direction,
               'grade', s.grade, 'strategy', s.strategy, 'strategy_status', s.strategy_status,
               'entry', s.entry, 'stop', s.stop, 'tp1', s.tp1, 'tp2', s.tp2, 'plan_r', s.plan_r,
               'reasoning', s.reasoning, 'bull_case', s.bull_case, 'bear_case', s.bear_case, 'invalid_if', s.invalid_if,
               'status', s.status, 'outcome_r', s.outcome_r, 'created_at', s.created_at, 'expires_at', s.expires_at,
               'filled_at', s.filled_at, 'resolved_at', s.resolved_at, 'delayed', s.delayed) js
        from s
    )
    select jsonb_build_object(
      'as_of', now(), 'tier', p_tier, 'delay_hours', case when p_tier = 'free' then 24 else 0 end,
      'live', coalesce((select jsonb_agg(js order by created_at desc) from j where status in ('working', 'filled')), '[]'),
      'recent', coalesce((select jsonb_agg(js order by resolved_at desc) from (
          select js, resolved_at from j where status in ('target', 'stop', 'breakeven', 'time_exit')
             and resolved_at > (case when delayed then v_cut else now() end) - interval '14 days'
           order by resolved_at desc limit 40) x), '[]'),
      -- What a free member is missing right now: symbol and count only, never prices.
      'locked', case when p_tier = 'free' then coalesce((
          select jsonb_agg(jsonb_build_object('symbol', symbol, 'group', grp, 'n', n) order by n desc, symbol)
            from (select symbol, grp, count(*) n from pub_setup_rows(now()) where symbol <> 'BTC' and status in ('working', 'filled') group by 1, 2) l), '[]')
        else '[]' end));
end $$;

-- Today ---------------------------------------------------------------------------------------------

create or replace function public.pub_today(p_tier text) returns jsonb
language plpgsql stable set search_path = public as $$
declare v_levels jsonb; v_setups jsonb;
begin
  if p_tier is null or p_tier not in ('free', 'pro') then raise exception 'pub_today: tier must be free or pro'; end if;
  v_levels := pub_levels(p_tier);
  v_setups := pub_setups(p_tier);

  return jsonb_build_object(
    'as_of', now(), 'tier', p_tier, 'delay_hours', case when p_tier = 'free' then 24 else 0 end,
    'brief', (select jsonb_build_object('date', d.thesis_date, 'regime', pub_clean(d.market_regime), 'bias', pub_clean(d.bias),
                 'scenario', pub_clean(d.primary_scenario), 'changes_mind', pub_clean(d.what_changes_our_mind), 'updated_at', d.created_at)
                from daily_thesis d where d.asset = 'MASTER' and d.status = 'active' order by d.created_at desc limit 1),
    'red_day', (select jsonb_build_object('day', e.day, 'red', e.red, 'events', pub_clean(e.events), 'updated_at', e.updated_at)
                  from econ_days e where e.day = (now() at time zone 'America/Phoenix')::date),
    'btc', (select e from jsonb_array_elements(v_levels -> 'groups' -> 'Crypto') e where e ->> 'asset' = 'BTC' limit 1),
    'assets', coalesce((select jsonb_agg(jsonb_build_object('asset', e ->> 'asset', 'group', e ->> 'group', 'section', e ->> 'section',
                  'price', e -> 'price', 'price_at', e -> 'price_at', 'chg_24h', e -> 'chg_24h',
                  'above', e -> 'above' -> 0, 'below', e -> 'below' -> 0, 'at_level', e -> 'at_level', 'status', e -> 'status', 'delayed', e -> 'delayed'))
                from jsonb_array_elements((v_levels -> 'groups' -> 'Crypto') || (v_levels -> 'groups' -> 'Stocks') || (v_levels -> 'groups' -> 'Gold')) e
               where e ->> 'asset' <> 'BTC' and e ->> 'section' in ('Core', 'Top 5')), '[]'),
    'setups', v_setups -> 'live',
    'locked', v_setups -> 'locked',
    'engine_7d', (select jsonb_build_object('sent', count(*) filter (where signal_at > now() - interval '7 days'),
                    'graded', count(r_net) filter (where exit_at > now() - interval '7 days'),
                    'net_r', round(sum(r_net) filter (where exit_at > now() - interval '7 days'), 2))
                    from prop_signals where pushed and not is_backtest and strategy_key <> 'my_plans'));
end $$;

-- Scorecard: the public track record ---------------------------------------------------------------

create or replace function public.pub_scorecard(p_days int default 90) returns jsonb
language sql stable set search_path = public as $$
  with r as (select * from pub_setup_rows(now()) where created_at > now() - make_interval(days => greatest(coalesce(p_days, 90), 1))),
  graded as (select * from r where status in ('target', 'stop', 'breakeven', 'time_exit')),
  lab as (
    select g.name, g.status, count(*) n, count(p.r_net) resolved, count(*) filter (where p.r_net > 0) wins,
           round(sum(p.r_net), 2) net_r, round(avg(p.r_net), 2) avg_r
      from prop_signals p join prop_strategies g using (strategy_key)
     where not p.pushed and not p.is_backtest and p.strategy_key <> 'my_plans' and p.signal_at > now() - make_interval(days => greatest(coalesce(p_days, 90), 1))
     group by g.name, g.status)
  select jsonb_build_object(
    'as_of', now(), 'days', p_days, 'from', now() - make_interval(days => greatest(coalesce(p_days, 90), 1)),
    'how_graded', 'Every setup is graded from the entry price to its stop or first target, wins and losses alike. '
      || 'R is profit or loss divided by the planned risk. A setup whose target traded before the entry ever filled is '
      || 'counted as missed, not as a win. Hypothetical: these are setups, not trades on a real account.',
    'streams', (select jsonb_agg(x order by x ->> 'stream' desc) from (
        select jsonb_build_object(
          'stream', s.stream,
          'label', case s.stream when 'signal' then 'Signal engine (setups sent)' else 'Level limits (A and A+)' end,
          'total', (select jsonb_build_object('setups', count(*), 'graded', count(*) filter (where status in ('target', 'stop', 'breakeven', 'time_exit')),
                      'target', count(*) filter (where status = 'target'), 'stop', count(*) filter (where status = 'stop'),
                      'breakeven', count(*) filter (where status = 'breakeven'), 'time_exit', count(*) filter (where status = 'time_exit'),
                      'missed', count(*) filter (where status = 'missed'), 'expired', count(*) filter (where status = 'expired'),
                      'open', count(*) filter (where status in ('working', 'filled')),
                      'net_r', round(sum(outcome_r), 2), 'avg_r', round(avg(outcome_r), 2),
                      'win_pct', round(100.0 * count(*) filter (where outcome_r > 0) / nullif(count(outcome_r), 0)))
                     from r where r.stream = s.stream),
          'by_grade', (select jsonb_agg(jsonb_build_object('grade', grade, 'graded', n, 'target', t, 'stop', st, 'breakeven', be, 'net_r', nr, 'avg_r', ar) order by grade)
                       from (select grade, count(*) n, count(*) filter (where status = 'target') t, count(*) filter (where status = 'stop') st,
                                    count(*) filter (where status = 'breakeven') be, round(sum(outcome_r), 2) nr, round(avg(outcome_r), 2) ar
                               from graded where graded.stream = s.stream group by grade) g),
          'by_strategy', (select jsonb_agg(jsonb_build_object('strategy', strategy, 'status', st, 'graded', n, 'wins', w, 'net_r', nr, 'avg_r', ar, 'missed', mi,
                            'sample_ok', n >= 30) order by n desc)
                          from (select strategy, max(strategy_status) st, count(*) filter (where status in ('target', 'stop', 'breakeven', 'time_exit')) n,
                                       count(*) filter (where outcome_r > 0) w, round(sum(outcome_r), 2) nr, round(avg(outcome_r), 2) ar,
                                       count(*) filter (where status = 'missed') mi
                                  from r where r.stream = s.stream group by strategy) g),
          'by_month', (select jsonb_agg(jsonb_build_object('month', m, 'graded', n, 'wins', w, 'net_r', nr) order by m)
                       from (select to_char(date_trunc('month', resolved_at at time zone 'America/Phoenix'), 'YYYY-MM') m, count(*) n,
                                    count(*) filter (where outcome_r > 0) w, round(sum(outcome_r), 2) nr
                               from graded where graded.stream = s.stream group by 1) g)) x
        from (values ('signal'), ('level')) s(stream)) q),
    'lab', jsonb_build_object(
      'note', 'Lab: strategies under test whose setups were not sent. Hypothetical, shown for transparency.',
      'by_strategy', (select jsonb_agg(jsonb_build_object('strategy', pub_clean(name), 'status', case status when 'live' then 'live' when 'paper' then 'testing' else 'retired' end,
                         'setups', n, 'graded', resolved, 'wins', wins, 'net_r', net_r, 'avg_r', avg_r) order by resolved desc) from lab)),
    'recent', (select jsonb_agg(jsonb_build_object('symbol', symbol, 'direction', direction, 'grade', grade, 'stream', stream, 'strategy', strategy,
                 'entry', entry, 'stop', stop, 'tp1', tp1, 'status', status, 'outcome_r', outcome_r, 'resolved_at', resolved_at) order by resolved_at desc)
               from (select * from graded order by resolved_at desc limit 30) g));
$$;

-- Access: service role only.
revoke execute on function public.pub_clean(text), public.pub_sym(text), public.pub_group(text), public.pub_level_strategy(text),
  public.pub_asset_levels(text, timestamptz, boolean), public.pub_levels(text), public.pub_setup_rows(timestamptz),
  public.pub_setups(text), public.pub_today(text), public.pub_scorecard(int) from public, anon, authenticated;
grant execute on function public.pub_clean(text), public.pub_sym(text), public.pub_group(text), public.pub_level_strategy(text),
  public.pub_asset_levels(text, timestamptz, boolean), public.pub_levels(text), public.pub_setup_rows(timestamptz),
  public.pub_setups(text), public.pub_today(text), public.pub_scorecard(int) to service_role;
