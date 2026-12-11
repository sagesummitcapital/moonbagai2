-- Paid-access launch, phase 2: the free tier changes from "24h delayed" to "BTC only" (Stavros, 2026-12-11).
-- free: BTC levels and BTC setups live. Every other market appears only as a name, plus a count of live
--       setups (symbol and count, never prices). The 30-day window and 'expired' are enforced by getMember();
--       an expired member is never passed to these functions.
-- pro:  everything live.
-- pub_asset_levels, pub_setup_rows and pub_scorecard are unchanged.

create or replace function public.pub_levels(p_tier text) returns jsonb
language plpgsql stable set search_path = public as $$
declare v_rows jsonb; v_locked jsonb;
begin
  if p_tier is null or p_tier not in ('free', 'pro') then raise exception 'pub_levels: tier must be free or pro'; end if;

  select jsonb_agg(x.j order by x.sec, x.pos) into v_rows from (
    select c.sec, c.pos, pub_asset_levels(c.asset, now(), false) || jsonb_build_object('section', c.section) j
      from mb_levels c
     where c.day = (select max(day) from mb_levels) and c.sec < 9
       and (p_tier = 'pro' or pub_sym(c.asset) = 'BTC')) x
   where x.j ? 'asset';

  if p_tier = 'free' then
    select jsonb_agg(jsonb_build_object('asset', pub_sym(c.asset), 'group', pub_group(c.asset), 'section', c.section) order by c.sec, c.pos)
      into v_locked from mb_levels c
     where c.day = (select max(day) from mb_levels) and c.sec < 9 and pub_sym(c.asset) <> 'BTC';
  end if;

  return jsonb_build_object(
    'as_of', now(), 'tier', p_tier,
    'groups', jsonb_build_object(
      'Crypto', coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(v_rows, '[]')) e where e ->> 'group' = 'Crypto'), '[]'),
      'Stocks', coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(v_rows, '[]')) e where e ->> 'group' = 'Stocks'), '[]'),
      'Gold',   coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(v_rows, '[]')) e where e ->> 'group' = 'Gold'), '[]')),
    -- Free only: the markets Pro covers, names only.
    'locked_assets', coalesce(v_locked, '[]'),
    'notes', jsonb_build_object(
      'Stocks', 'Levels and market read. No stock trade signals yet.',
      'Gold', 'Gold levels arrive with the markets update.'));
end $$;

create or replace function public.pub_setups(p_tier text) returns jsonb
language plpgsql stable set search_path = public as $$
begin
  if p_tier is null or p_tier not in ('free', 'pro') then raise exception 'pub_setups: tier must be free or pro'; end if;

  return (with j as (
      select s.*, jsonb_build_object('id', s.id, 'stream', s.stream, 'symbol', s.symbol, 'group', s.grp, 'direction', s.direction,
               'grade', s.grade, 'strategy', s.strategy, 'strategy_status', s.strategy_status,
               'entry', s.entry, 'stop', s.stop, 'tp1', s.tp1, 'tp2', s.tp2, 'plan_r', s.plan_r,
               'reasoning', s.reasoning, 'bull_case', s.bull_case, 'bear_case', s.bear_case, 'invalid_if', s.invalid_if,
               'status', s.status, 'outcome_r', s.outcome_r, 'created_at', s.created_at, 'expires_at', s.expires_at,
               'filled_at', s.filled_at, 'resolved_at', s.resolved_at) js
        from pub_setup_rows(now()) s where p_tier = 'pro' or s.symbol = 'BTC'
    )
    select jsonb_build_object(
      'as_of', now(), 'tier', p_tier,
      'live', coalesce((select jsonb_agg(js order by created_at desc) from j where status in ('working', 'filled')), '[]'),
      'recent', coalesce((select jsonb_agg(js order by resolved_at desc) from (
          select js, resolved_at from j where status in ('target', 'stop', 'breakeven', 'time_exit') and resolved_at > now() - interval '14 days'
           order by resolved_at desc limit 40) x), '[]'),
      -- What a free member is missing right now: symbol and count only, never prices.
      'locked', case when p_tier = 'free' then coalesce((
          select jsonb_agg(jsonb_build_object('symbol', symbol, 'group', grp, 'n', n) order by n desc, symbol)
            from (select symbol, grp, count(*) n from pub_setup_rows(now()) where symbol <> 'BTC' and status in ('working', 'filled') group by 1, 2) l), '[]')
        else '[]' end));
end $$;

create or replace function public.pub_today(p_tier text) returns jsonb
language plpgsql stable set search_path = public as $$
declare v_levels jsonb; v_setups jsonb;
begin
  if p_tier is null or p_tier not in ('free', 'pro') then raise exception 'pub_today: tier must be free or pro'; end if;
  v_levels := pub_levels(p_tier);
  v_setups := pub_setups(p_tier);

  return jsonb_build_object(
    'as_of', now(), 'tier', p_tier,
    'brief', (select jsonb_build_object('date', d.thesis_date, 'regime', pub_clean(d.market_regime), 'bias', pub_clean(d.bias),
                 'scenario', pub_clean(d.primary_scenario), 'changes_mind', pub_clean(d.what_changes_our_mind), 'updated_at', d.created_at)
                from daily_thesis d where d.asset = 'MASTER' and d.status = 'active' order by d.created_at desc limit 1),
    'red_day', (select jsonb_build_object('day', e.day, 'red', e.red, 'events', pub_clean(e.events), 'updated_at', e.updated_at)
                  from econ_days e where e.day = (now() at time zone 'America/Phoenix')::date),
    'btc', (select e from jsonb_array_elements(v_levels -> 'groups' -> 'Crypto') e where e ->> 'asset' = 'BTC' limit 1),
    'assets', coalesce((select jsonb_agg(jsonb_build_object('asset', e ->> 'asset', 'group', e ->> 'group', 'section', e ->> 'section',
                  'price', e -> 'price', 'price_at', e -> 'price_at', 'chg_24h', e -> 'chg_24h',
                  'above', e -> 'above' -> 0, 'below', e -> 'below' -> 0, 'at_level', e -> 'at_level', 'status', e -> 'status'))
                from jsonb_array_elements((v_levels -> 'groups' -> 'Crypto') || (v_levels -> 'groups' -> 'Stocks') || (v_levels -> 'groups' -> 'Gold')) e
               where e ->> 'asset' <> 'BTC' and e ->> 'section' in ('Core', 'Top 5')), '[]'),
    'locked_assets', v_levels -> 'locked_assets',
    'setups', v_setups -> 'live',
    'locked', v_setups -> 'locked',
    'engine_7d', (select jsonb_build_object('sent', count(*) filter (where signal_at > now() - interval '7 days'),
                    'graded', count(r_net) filter (where exit_at > now() - interval '7 days'),
                    'net_r', round(sum(r_net) filter (where exit_at > now() - interval '7 days'), 2))
                    from prop_signals where pushed and not is_backtest and strategy_key <> 'my_plans'));
end $$;

revoke execute on function public.pub_levels(text), public.pub_setups(text), public.pub_today(text) from public, anon, authenticated;
grant execute on function public.pub_levels(text), public.pub_setups(text), public.pub_today(text) to service_role;
