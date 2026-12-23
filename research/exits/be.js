// Breakeven-stop test. Same trades, only the exit changes. Execution on 1h BloFin bars, fees + slippage as in lab_rt_sim.
// Each breakeven variant is graded two ways because a 1h bar hides the order of prices:
//  lo = pessimistic (bar that hits trigger and also entry -> out at entry; bar that hits trigger and the original stop -> full loss)
//  hi = optimistic (stop moves only from the next bar; trigger+original stop in one bar -> out at entry)
const fs=require('fs'),L=require('./lib');const H=36e5,D=864e5,Y=Date.parse('2026-01-01');const R=L.regime();const TF={'1h':H,'4h':4*H,'1d':D};
const cs={},ix={};const bars=c=>{if(!cs[c]){cs[c]=L.load(c);ix[c]=new Map(cs[c].map((x,i)=>[x[0],i]))}return cs[c]};
const S=JSON.parse(fs.readFileSync('be/trades.json'));for(const x of S){if(x.o==='scan'){x.rn=x.rg}}
for(let i=S.length-1;i>=0;i--)if(S[i].k==='pb1h_long')S.splice(i,1);
for(const l of fs.readFileSync('C:/Users/Stiggy/Desktop/AI Project/moonbagai2/research/longs/pb1h_long_trades.csv','utf8').trim().split('\n').slice(1)){const q=l.split(',');const e=+q[2],st=+q[3];S.push({k:'pb1h_long',side:'long',c:q[0],tf:'1h',pl:Date.parse(q[1])-H,fi:Date.parse(q[1]),e,st,tp:e+2*(e-st),hold:121,o:'lim',rn:+q[4]})}
// fbo4h_short from its csv
for(const l of fs.readFileSync('C:/Users/Stiggy/Desktop/AI Project/moonbagai2/research/longs/fbo4h_short_trades.csv','utf8').trim().split('\n').slice(1)){const q=l.split(',');const e=+q[2],st=+q[3];S.push({k:'fbo4h_short',side:'short',c:q[0],tf:'4h',pl:Date.parse(q[1]),fi:Date.parse(q[1]),e,st,tp:e-3*(st-e),hold:60,o:'csv',rn:+q[4],mk:1})}
// monday_breakout rebuilt from the live rule (BTC, ETH), limit at the close, good until the week ends
for(const c of ['BTC','ETH']){const b=bars(c),d=L.agg(b,24);for(let w=Date.parse('2023-01-16');w<b.at(-1)[0];w+=7*D){let hi=0,lo=1e18,n=0;for(let u=0;u<24;u++){const i=ix[c].get(w+u*H);if(i===undefined)continue;hi=Math.max(hi,b[i][2]);lo=Math.min(lo,b[i][3]);n++}if(n<20)continue;for(let t=w+D;t<w+7*D;t+=H){const i=ix[c].get(t);if(i===undefined)continue;const cl=b[i][4];if(cl<=hi&&cl>=lo)continue;const dd=d.filter(z=>z.t<Math.floor(t/D)*D).slice(-50);if(dd.length<50)break;const sma=dd.reduce((s,z)=>s+z.c,0)/50;const up=cl>hi&&cl>sma,dn=cl<lo&&cl<sma;if(!up&&!dn)continue;const st=up?lo:hi,s=up?1:-1;let f=null;for(let k=i+1;k<b.length&&b[k][0]<w+7*D;k++){if(s*(b[k][s>0?3:2]-cl*(1-s*.0005))<=0){f=k;break}if(s*(b[k][s>0?2:3]-(cl+2*(cl-st)))>=0)break}if(f!=null)S.push({k:'monday_breakout',side:up?'long':'short',c,tf:'1h',pl:t,fi:b[f][0],e:cl,st,tp:cl+2*(cl-st),hold:Math.max(1,Math.round((w+7*D-b[f][0])/H)),o:'mon',rn:null});break}}}
const V=[['base',null],['BE .3',.3],['BE .5',.5],['BE .75',.75],['BE 1',1],['BE 1.5',1.5],['TP 1R','tp']];
function sim(x,be,mode){const b=bars(x.c),d=x.side==='long'?1:-1,u=Math.abs(x.e-x.st);const mkt=x.o==='scan'&&x.k!=='pb1h_long';let i;
 if(mkt){i=ix[x.c].get(x.fi+TF[x.tf])}else{const s=ix[x.c].get(x.fi);if(s===undefined)return null;const n=x.o==='csv'||x.k==='pb1h_long'||x.o==='mon'?1:TF[x.tf]/H;i=null;for(let j=s;j<s+n&&j<b.length;j++)if(n===1||d*(b[j][d>0?3:2]-x.e*(1-d*.0005))<=0){i=j;break}}
 if(i==null)return null;const lab=!mkt&&!['csv','lim','mon'].includes(x.o);const end=lab?ix[x.c].get(x.fi)+(x.hold+1)*TF[x.tf]/H:i+Math.round(x.hold*TF[x.tf]/H);const tpR=be==='tp'?1:Math.abs(x.tp-x.e)/u,tr=typeof be==='number'?be:Infinity;let act=false,r,o,trig=false;
 for(let j=i;;j++){if(j>=b.length)return null;const k=b[j],fav=d*((d>0?k[2]:k[3])-x.e)/u,adv=d*((d>0?k[3]:k[2])-x.e)/u,op=d*(k[1]-x.e)/u,first=j===i;
  if(act){if(adv<=0){r=Math.min(0,j>i?op:0);o='be';break}}
  else if(adv<=-1){if(mode==='hi'&&fav>=tr&&!(first&&!mkt)){r=0;o='be';break}r=first?-1:Math.min(-1,op);if(!(r>-3))r=-3;o='stop';break}
  if(fav>=tpR&&!(first&&!mkt)){r=tpR;o='tp';break}
  if(!act&&fav>=tr&&!(first&&!mkt&&mode==='lo'&&false)){trig=true;if(mode==='lo'&&adv<=0){r=0;o='be';break}act=true}
  if(j>=end-1){r=d*(k[4]-x.e)/u;o='time';break}}
 const cost=(x.o==='csv'?.0011:.0002)+(o==='tp'?.0002:.0011);return{r:r-cost*x.e/u,o,trig}}
const G={'rf1h_pump|short':g=>g.r30<=-.15||(g.tr==='down'&&g.vo==='high'),'rf4h_pump|short':g=>g.r30<=-.15||/down\/high|up\/low/.test(g.tr+'/'+g.vo),'h30s2bo|long':g=>g.r30>=.15,'h30s2bo|short':g=>/(down|up)\/low/.test(g.tr+'/'+g.vo),'h30s3bo|long':g=>g.r30>=.15||g.tr+g.vo==='uplow','h30s3bo|short':g=>/(down|up)\/low/.test(g.tr+'/'+g.vo),'h60s2bo|long':g=>g.r30>=.15||g.tr+g.vo==='uphigh','h60s2bo|short':g=>/(down|up)\/low|chop\/high/.test(g.tr+'/'+g.vo),'ladder_4h|long':g=>g.r30>=.15||g.tr+g.vo==='uphigh','ladder_4h|short':g=>g.r30<=-.15||g.tr+g.vo==='uplow','pb1h_long|long':g=>g.r30>=.15,'rs4h_bo|long':g=>g.r30>=.15||g.tr==='up','fb4h_long|long':g=>g.tr+g.vo==='choplow'};
const out=[];let no=0;for(const x of S){const z={k:x.k,s:x.side,c:x.c,t:x.fi,rn:x.rn,v:{}};const g=R.get(Math.floor((x.pl+(TF[x.tf]))/D)*D);const f=G[x.k+'|'+x.side];z.q=!!(g&&f&&f(g));z.g=f?1:0;let ok=1;for(const [n,b] of V){const lo=sim(x,b,'lo'),hi=sim(x,b,'hi');if(!lo||!hi){ok=0;break}z.v[n]=[lo.r,hi.r,lo.o,hi.o]}if(ok)out.push(z);else no++}
fs.writeFileSync('be/out.json',JSON.stringify(out));console.log('replayed',out.length,'skipped',no);
const m=a=>a.reduce((s,x)=>s+x,0)/a.length;const by={};for(const z of out)(by[z.k]??=[]).push(z);
console.log('replay check: strategy n recorded replayed corr-within-0.1');for(const k in by){const a=by[k].filter(z=>z.rn!=null&&isFinite(z.rn));if(a.length)console.log(k.padEnd(16),a.length,m(a.map(z=>z.rn)).toFixed(3),m(a.map(z=>z.v.base[0])).toFixed(3),(m(a.map(z=>Math.abs(z.rn-z.v.base[0])<.1?1:0))*100).toFixed(0)+'%')}
