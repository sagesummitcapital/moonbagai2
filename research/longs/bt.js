// long-only research engine. All execution on 1h bars.
const L=require('./lib');const H=36e5,D=864e5;
const R=L.regime();const reg=t=>R.get(Math.floor(t/D)*D);
const roll=(a,n,f)=>a.map((_,i)=>i<n-1?null:f(a,i-n+1,i));
const ema=(x,n)=>{const k=2/(n+1);let e=x[0];return x.map((v,i)=>{e=i?v*k+e*(1-k):v;return i<n*2?null:e})};
function ind(b){const n=b.length,c=b.map(x=>x.c);b.tr=b.map((x,i)=>i?Math.max(x.h-x.l,Math.abs(x.h-b[i-1].c),Math.abs(x.l-b[i-1].c)):x.h-x.l);
 b.atr=roll(b.tr,14,(a,s,e)=>{let z=0;for(let j=s;j<=e;j++)z+=a[j];return z/14});b.e20=ema(c,20);b.e50=ema(c,50);b.e200=ema(c,200);
 let g=0,l=0;b.rsi=c.map((v,i)=>{if(!i)return 50;const d=v-c[i-1];g=(g*13+Math.max(d,0))/14;l=(l*13+Math.max(-d,0))/14;return i<20?50:100*g/(g+l||1)});
 b.vm=roll(b.map(x=>x.v),20,(a,s,e)=>{let z=0;for(let j=s;j<=e;j++)z+=a[j];return z/20});
 b.sd=c.map((v,i)=>{if(i<19)return null;let m=0,s=0;for(let j=i-19;j<=i;j++)m+=c[j];m/=20;for(let j=i-19;j<=i;j++)s+=(c[j]-m)**2;return [m,Math.sqrt(s/19)]});return b}
const ll=(b,i,n)=>{let m=1e18;for(let j=Math.max(0,i-n+1);j<=i;j++)m=Math.min(m,b[j].l);return m},hh=(b,i,n)=>{let m=0;for(let j=Math.max(0,i-n+1);j<=i;j++)m=Math.max(m,b[j].h);return m};
const Dt={};for(const a of L.COINS){const h=L.load(a);const m1=L.agg(h,1);Dt[a]={raw:h,1:ind(m1),4:ind(L.agg(h,4)),24:ind(L.agg(h,24))}}
for(const a of L.COINS)for(const tf of [1,4,24]){const m=new Map(Dt.BTC[tf].map((x,i)=>[x.t,i]));Dt[a][tf].bi=Dt[a][tf].map(x=>m.get(x.t))}
// sig: {i:last 1h idx known, lim:price|null(market next open), stop:price or fn, tp in R, valid,hold (1h bars)}
function sim(a,s){const b=Dt[a].raw;let i=s.i+1;if(i>=b.length)return null;let e,f;
 if(s.lim==null){e=b[i][1];f=i}else{e=s.lim;const tpx=e+(e-s.stop(e))*s.R;for(;;i++){if(i>=b.length)return {open:1,x:b.length};if(i>s.i+s.valid)return {x:i};if(b[i][3]<=e*0.9995){f=i;break}if(b[i][2]>=tpx&&i>s.i+1)return {x:i}}}
 if(b[f][1]<e)e=Math.max(b[f][1],0);// gap fill at open
 const st=s.stop(s.lim??e),u=e-st;if(!(u>0)||u/e<0.004||u/e>0.35)return {x:f};const tp=e+u*s.R;let mfe=0,r,x,o;
 for(let j=f;;j++){if(j>=b.length){return {open:1,x:j,e,f}}const k=b[j];
  if(k[3]<=st){r=-1-(j>f&&k[1]<st?(st-k[1])/u:0);x=j;o='stop';break}
  if((j>f||s.lim==null)&&k[2]>=tp){r=s.R;x=j;o='tp';break}mfe=Math.max(mfe,(k[2]-e)/u);
  if(j-f>=s.hold){r=(k[4]-e)/u;x=j;o='time';break}}
 const cost=(s.lim==null?.0011:.0002)+(o==='tp'?.0002:.0011);return {r:r-cost*e/u,x,f,e,st,o,t:b[f][0],p:b[s.i][0]+H,u:u/e,mfe}}
function run(gen,o){const T=[];for(const a of (o.coins||L.COINS)){let busy=-1;for(const s of gen(a)){if(s.i<=busy)continue;const pr=reg(Dt[a].raw[s.i][0]+H);if(!pr||(o.reg&&!o.reg(pr)))continue;const z=sim(a,s);if(!z)continue;busy=z.x;if(z.r!=null)T.push({a,...z,g:pr})}}return T}
function st(T){const n=T.length;if(!n)return{n:0};const m=T.reduce((s,x)=>s+x.r,0)/n;const g={};for(const x of T){const k=Math.floor(x.t/D/1);(g[k]??=[]).push(x.r)}// cluster by day
 const ks=Object.values(g);let v=0;for(const q of ks)v+=q.reduce((s,r)=>s+(r-m),0)**2;const se=Math.sqrt(v)/n;return{n,m,t:m/se,days:ks.length,win:T.filter(x=>x.r>0).length/n,dayavg:ks.reduce((s,q)=>s+q.reduce((a,b)=>a+b,0)/q.length,0)/ks.length}}
module.exports={L,Dt,reg,sim,run,st,ll,hh,H,D,R}
