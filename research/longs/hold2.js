// PRE-REGISTERED (picked on 2023-2025 only). Holdout = 2026, run once.
const B=require('./bt');const {F,X,a4}=require('./fam');const {Q}=require('./r2');
const P=[['R1','btcNearLow','rsbo72_0.05_1h','5%|1R|240h'],['R2','btcNearLow','bo72_1h','5%|3R|120h'],['R3','btcUp20','thrust12_0.04_1_1h','struct|3R|240h'],['R4','btcDn20','fib0.5_12_4_4h','struct|2R|48h'],['R5','btcNearLow','rsi25up_4h','2atr4|3R|240h']];
const CUT=Date.parse('2026-01-01');const ep=t=>t<Date.parse('2026-04-01')?'Feb-Mar':t<Date.parse('2026-08-01')?'Jun':'Nov-Dec';
for(const [n,q,k,x] of P){const S={};for(const a of B.L.COINS){S[a]=F[k](a).filter(s=>{s.t=B.Dt[a].raw[s.i][0]+B.H;const g=B.reg(s.t);return s.t>=CUT&&g&&g.tr==='down'&&g.vo==='high'&&Q[q](s.t)});for(const s of S[a])s.a4=a4(a,s)}
 const all=X.filter(z=>/^(5%|2atr4|struct)/.test(z.n)).map(z=>B.st(B.run(a=>S[a].map(z.mk),{})).m).sort((a,b)=>a-b);
 const T=B.run(a=>S[a].map(X.find(z=>z.n===x).mk),{});const s=B.st(T);const e={};for(const z of T){const w=ep(z.t);(e[w]??=[0,0]);e[w][0]++;e[w][1]+=z.r}
 console.log(n.padEnd(11),x.padEnd(14),`n${s.n} days${s.days} avg ${s.m?.toFixed(3)} t${s.t?.toFixed(2)} day ${s.dayavg?.toFixed(2)} win ${s.win?.toFixed(2)} | med exits ${all[all.length>>1]?.toFixed(3)} pos ${all.filter(z=>z>0).length}/27 |`,Object.entries(e).map(([w,v])=>w+'('+v[0]+') '+(v[1]/v[0]).toFixed(2)).join('  '))}
