-- Lab only (12/18 regime review): replays 12 entry ideas + a baseline, both sides, two stops, tagged with the BTC market type.
create table if not exists public.lab_regime_scan (asset text, sig text, side text, stop_atr numeric, placed_at timestamptz, exit_at timestamptz, r_net numeric, trend text, vol text, r30 numeric);
alter table public.lab_regime_scan enable row level security;
revoke all on public.lab_regime_scan from public, anon, authenticated;
create or replace function public.lab_regime_scan_run(p_asset text) returns int language plpgsql security definer set search_path to 'public' as $
#variable_conflict use_column
declare names text[] := array['rsi_fade','ma50_reject','bb_fade','rel_bo20','failed_bo20','fade8','fade15','bo20_btc','bo60','flag','rel_fade','ma20_pull','base'];
  ts timestamptz[]; o float8[]; h float8[]; l float8[]; c float8[]; a float8[]; sg text[]; sl text[]; tr text[]; vo text[]; rr numeric[];
  n int; i int; j int; g int; d int; m float8; e float8; u float8; st float8; tp float8; r float8; busy int; cnt int := 0; bits text[];
begin
  delete from lab_regime_scan where asset = p_asset;
  with b0 as (select x.ts, x.o, x.h, x.l, x.c, b.c bc from bt_candles x left join bt_candles b on b.asset='BTC' and b.tf='4h' and b.ts=x.ts where x.asset=p_asset and x.tf='4h'),
  b1 as (select *, lag(c) over w pc, lag(h) over w ph, lag(l) over w pl, c/lag(c,6) over w-1 r6, c/lag(c,42) over w-1 r42, bc/lag(bc,42) over w-1 br42,
     avg(h-l) over (w rows between 13 preceding and current row) atr, avg(c) over (w rows between 19 preceding and current row) s20, stddev_samp(c) over (w rows between 19 preceding and current row) sd,
     avg(c) over (w rows between 49 preceding and current row) s50, avg(c) over (w rows between 99 preceding and current row) s100,
     max(h) over (w rows between 20 preceding and 1 preceding) hh20, min(l) over (w rows between 20 preceding and 1 preceding) ll20,
     max(h) over (w rows between 60 preceding and 1 preceding) hh60, min(l) over (w rows between 60 preceding and 1 preceding) ll60,
     max(bc) over (w rows between 20 preceding and 1 preceding) bh20, min(bc) over (w rows between 20 preceding and 1 preceding) bl20,
     row_number() over w rn from b0 window w as (order by b0.ts)),
  b2 as (select *, sum(greatest(c-pc,0)) over (w rows between 13 preceding and current row) / nullif(sum(abs(c-pc)) over (w rows between 13 preceding and current row),0)*100 rsi,
     max(r6) over (w rows between 2 preceding and current row) mx6, min(r6) over (w rows between 2 preceding and current row) mn6, lag(s20+2*sd) over w pub, lag(s20-2*sd) over w plb from b1 window w as (order by b1.ts)),
  b3 as (select *, lag(rsi) over (order by b2.ts) prsi from b2)
  select array_agg(x.ts order by x.ts), array_agg(x.o::float8 order by x.ts), array_agg(x.h::float8 order by x.ts), array_agg(x.l::float8 order by x.ts), array_agg(x.c::float8 order by x.ts), array_agg(x.atr::float8 order by x.ts),
   array_agg(concat((prsi>=65 and rsi<65)::int,(h>=s50 and c<s50 and c<o and s20<s50)::int,(pc>pub and c<pc)::int,(c<ll20 and r42-br42< -0.05)::int,(h>hh20 and c<hh20 and c<o)::int,
     (mx6>=0.08 and c<pl)::int,(mx6>=0.15 and c<pl)::int,(c<ll20 and bc<bl20)::int,(c<ll60)::int,(r42< -0.10 and mx6>0.03 and c<pl)::int,(r42-br42>0.15 and c<pl)::int,(c<s20 and s20<s50 and s50<s100 and h>=s20 and c<o)::int,(rn%12=0)::int) order by x.ts),
   array_agg(concat((prsi<=35 and rsi>35)::int,(l<=s50 and c>s50 and c>o and s20>s50)::int,(pc<plb and c>pc)::int,(c>hh20 and r42-br42>0.05)::int,(l<ll20 and c>ll20 and c>o)::int,
     (mn6<= -0.08 and c>ph)::int,(mn6<= -0.15 and c>ph)::int,(c>hh20 and bc>bh20)::int,(c>hh60)::int,(r42>0.10 and mn6< -0.03 and c>ph)::int,(r42-br42< -0.15 and c>ph)::int,(c>s20 and s20>s50 and s50>s100 and l<=s20 and c>o)::int,(rn%12=0)::int) order by x.ts),
   array_agg(q.trend order by x.ts), array_agg(q.vol order by x.ts), array_agg(q.r30 order by x.ts)
   into ts,o,h,l,c,a,sg,sl,tr,vo,rr
   from b3 x left join (select g2.day, g2.trend, g2.vol, round(g2.btc_close/nullif(lag(g2.btc_close,30) over (order by g2.day),0)-1,4) r30 from lab_regime g2) q on q.day=((x.ts+interval '4 hours') at time zone 'utc')::date;
  n := array_length(ts,1);
  for d in select unnest(array[-1,1]) loop
    bits := case when d=-1 then sg else sl end;
    foreach m in array array[1.5,3.0] loop
      for g in 1..13 loop
        busy := 0;
        for i in 101..n-1 loop
          continue when i < busy or substr(bits[i],g,1)<>'1' or tr[i] is null or vo[i] is null;
          e := o[i+1]; u := m*a[i]; continue when u<=0 or u/e<0.005 or u/e>0.30;
          st := e-d*u; tp := e+d*2*u; r := null; j := i+1;
          while j <= least(n,i+30) loop
            if d*( (case when d=1 then l[j] else h[j] end) - st) <= 0 then r := -1 - 0.0017*e/u; exit; end if;
            if d*( (case when d=1 then h[j] else l[j] end) - tp) >= 0 then r := 2 - 0.0010*e/u; exit; end if;
            j := j+1;
          end loop;
          if r is null then exit when i+30>n; j := i+30; r := d*(c[j]-e)/u - 0.0017*e/u; end if;
          insert into lab_regime_scan values (p_asset,names[g],case when d=1 then 'long' else 'short' end,m,ts[i],ts[j],round(r::numeric,3),tr[i],vo[i],rr[i]);
          cnt := cnt+1; busy := j;
        end loop;
      end loop;
    end loop;
  end loop;
  return cnt;
end $$;
revoke all on function public.lab_regime_scan_run(text) from public, anon, authenticated;

-- same scan for any timeframe (4h, 1h, 15m)
do $x$ declare d text := pg_get_functiondef('lab_regime_scan_run'::regproc); d0 text; p text[]; pairs text[][] := array[
 ['FUNCTION public.lab_regime_scan_run(p_asset text)','FUNCTION public.lab_regime_scan_tf(p_asset text, p_tf text)'],
 ['asset = p_asset;','asset = p_asset and tf = p_tf;'],
 ['b.tf=''4h''','b.tf=p_tf'],['x.tf=''4h''','x.tf=p_tf'],
 ['interval ''4 hours''','p_tf::interval'],
 ['r42-br42< -0.05','r42-br42< -0.05*f'],['r42-br42>0.05','r42-br42>0.05*f'],['mx6>=0.08','mx6>=0.08*f'],['mx6>=0.15','mx6>=0.15*f'],['mn6<= -0.08','mn6<= -0.08*f'],['mn6<= -0.15','mn6<= -0.15*f'],
 ['r42< -0.10 and mx6>0.03','r42< -0.10*f and mx6>0.03*f'],['r42>0.10 and mn6< -0.03','r42>0.10*f and mn6< -0.03*f'],['r42-br42>0.15','r42-br42>0.15*f'],['r42-br42< -0.15','r42-br42< -0.15*f'],
 ['u/e<0.005','u/e<0.003'],['vo[i],rr[i])','vo[i],rr[i],p_tf)'],['declare names text[]','declare f numeric := case p_tf when ''4h'' then 1 when ''1h'' then 0.5 else 0.25 end; names text[]']]; i int;
begin
 alter table lab_regime_scan add column if not exists tf text default '4h';
 update lab_regime_scan set tf='4h' where tf is null;
 for i in 1..array_length(pairs,1) loop d0 := d; d := replace(d,pairs[i][1],pairs[i][2]); if d=d0 then raise exception 'no match %', pairs[i][1]; end if; end loop;
 execute d;
 revoke all on function lab_regime_scan_tf(text,text) from public, anon, authenticated;
end $x$;
