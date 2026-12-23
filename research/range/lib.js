const fs=require('fs');const H=36e5,D=864e5;
const rd=(d,a)=>{const f=`${__dirname}/${d}/${a}_1H.json`;return fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):[]};
exports.COINS=fs.readdirSync(__dirname+'/data').map(f=>f.split('_')[0]).sort();
// Coinbase before BloFin starts, gaps filled flat
exports.load=a=>{const n=rd('data',a),t0=n[0][0],r=rd('old',a).filter(k=>k[0]<t0).concat(n),o=[];
 for(const k of r){while(o.length&&k[0]-o[o.length-1][0]>H){const p=o[o.length-1];o.push([p[0]+H,p[4],p[4],p[4],p[4],0])}o.push(k)}return o};
const agg=exports.agg=(b,hrs,part)=>{const o=[],s=hrs*H;for(let i=0;i<b.length;i++){const q=Math.floor(b[i][0]/s)*s;let x=o[o.length-1];
 if(!x||x.t!==q)o.push({t:q,o:b[i][1],h:b[i][2],l:b[i][3],c:b[i][4],i,n:1});else{x.h=Math.max(x.h,b[i][2]);x.l=Math.min(x.l,b[i][3]);x.c=b[i][4];x.i=i;x.n++}}
 if(!part&&o.length&&o[o.length-1].n<hrs)o.pop();return o};
// same rule as mb_regime_state; key = day on which it is known
exports.regime=()=>{const d=agg(exports.load('BTC'),24),rv=[],R=new Map();
 for(let i=0;i<d.length;i++){const lr=[];for(let j=Math.max(1,i-19);j<=i;j++)lr.push(Math.log(d[j].c/d[j-1].c));const m=lr.reduce((a,b)=>a+b,0)/lr.length;
  rv[i]=lr.length<20?null:Math.sqrt(lr.reduce((a,b)=>a+(b-m)**2,0)/(lr.length-1)*365);const av=k=>{let s=0;for(let j=i-k+1;j<=i;j++)s+=d[j].c;return s/k};
  if(i>=120){const a=av(20),b=av(50),tr=d[i].c>b&&a>b?'up':d[i].c<b&&a<b?'down':'chop',h=rv.slice(Math.max(0,i-365),i).filter(x=>x!=null).sort((x,y)=>x-y),n=h.length,md=n%2?h[(n-1)/2]:(h[n/2-1]+h[n/2])/2;
   R.set(d[i].t+D,{tr,vo:rv[i]>md?'high':'low',r30:d[i].c/d[i-30].c-1})}}return R};
// context for one coin: 4h bars, atr, daily-derived engine levels, pivots
exports.ctx=(a,part)=>{const b=exports.load(a),f=agg(b,4,part),d=agg(b,24,true),n=f.length;const atr=[],ph=[],pl=[];let s=0;
 for(let i=0;i<n;i++){s+=f[i].h-f[i].l;if(i>=14)s-=f[i-14].h-f[i-14].l;atr[i]=i>=13?s/14:null}
 const piv=(x,w)=>{const o=[];for(let i=w;i<x.length-w;i++){let hi=true,lo=true;for(let j=i-w;j<=i+w;j++){if(x[j].h>x[i].h||(j<i&&x[j].h===x[i].h))hi=false;if(x[j].l<x[i].l||(j<i&&x[j].l===x[i].l))lo=false}
  if(hi)o.push({i,k:i+w,p:x[i].h});if(lo)o.push({i,k:i+w,p:x[i].l})}return o};
 const p4=piv(f,3),pd=piv(d,3),di=new Map(d.map((x,i)=>[x.t,i]));
 // engine levels for a UTC day, from closed days plus opens already printed
 const eng=new Map();for(let i=62;i<d.length;i++){const T=d[i].t,w0=T-((new Date(T).getUTCDay()+6)%7)*D,g=t=>d[di.get(t)],L=[d[i-1].h,d[i-1].l];
  const wk=(x)=>{let h=-1,l=1e99;for(let k=0;k<7;k++){const z=g(x+k*D);if(z){h=Math.max(h,z.h);l=Math.min(l,z.l)}}return h>0?[h,l]:[]};
  if(g(w0))L.push(g(w0).o);L.push(...wk(w0-7*D));if(T>w0&&g(w0))L.push(g(w0).h,g(w0).l);
  const dt=new Date(T),m=Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth(),1),pm=Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()-1,1);if(g(m))L.push(g(m).o);if(g(pm))L.push(g(pm).o);
  // daily swing highs/lows, last 180 days, confirmed before today
  for(const q of pd)if(q.k<i&&q.i>i-180)L.push(q.p);eng.set(T,L)}
 let q0=0;const clusters=i=>{while(q0<p4.length&&p4[q0].i<i-180)q0++;const v=[];for(let k=q0;k<p4.length&&p4[k].k<=i;k++)v.push(p4[k].p);v.sort((x,y)=>x-y);
  const o=[];let g=[];for(const x of v){if(g.length&&x-g[0]>0.6*atr[i]){o.push([g.reduce((a,b)=>a+b)/g.length,g.length]);g=[]}g.push(x)}if(g.length)o.push([g.reduce((a,b)=>a+b)/g.length,g.length]);return o};
 const wind=(i,w)=>{let h=-1,l=1e99;for(let j=i-w+1;j<=i;j++){h=Math.max(h,f[j].h);l=Math.min(l,f[j].l)}return[l,h]};
 const day=i=>Math.floor((f[i].t)/D)*D;
 const atrD=i=>{const k=di.get(day(i));let s=0;for(let j=k-14;j<k;j++)s+=d[j].h-d[j].l;return s/14};
 // three range definitions, all known at the close of 4h bar i
 const range=(def,i,cl)=>{const c=f[i].c,A=atr[i];
  if(def==='d5')return wind(i,30);
  if(def==='formed'){const[l,h]=wind(i,18);let th=0,tl=0;for(let j=i-17;j<=i;j++){if(f[j].h>=h-.25*A)th++;if(f[j].l<=l+.25*A)tl++}
   return h-l<=1.5*atrD(i)&&th>=2&&tl>=2?[l,h]:null}
  let l=null,h=null;for(const[p,n]of cl){if(n<2)continue;if(p<=c-.25*A)l=p;else if(p>=c+.25*A&&h==null)h=p}return l&&h?[l,h]:null};
 const next=(i,l,h,cl)=>{const A=atr[i],L=(eng.get(day(i))||[]).concat(cl.filter(x=>x[1]>1).map(x=>x[0]));let u=null,dn=null;for(const p of L){if(p>h+.5*A&&(u==null||p<u))u=p;if(p<l-.5*A&&(dn==null||p>dn))dn=p}return[dn,u]};
 return{b,f,atr,clusters,range,next,day,n}};
exports.DEFS=['d5','formed','sr'];exports.H=H;exports.D=D;
