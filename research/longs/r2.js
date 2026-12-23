const B=require('./bt');const {F,X,a4}=require('./fam');const {isMainThread,Worker,workerData,parentPort}=require('worker_threads');
const CUT=Date.parse(process.env.CUT||'2026-01-01');const b4=B.Dt.BTC[4],b1d=B.Dt.BTC[24];
const at=(b,t,h)=>{let lo=0,hi=b.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(b[m].t+h*B.H<=t)lo=m;else hi=m-1}return lo};
const Q={all:()=>1,btcUp20:t=>{const i=at(b4,t,4);return b4[i].c>b4.e20[i]},btcDn20:t=>{const i=at(b4,t,4);return b4[i].c<b4.e20[i]},btcUp50:t=>{const i=at(b4,t,4);return b4.e20[i]>b4.e50[i]},
 btcDeep:t=>B.reg(t).r30<-.15,btcMild:t=>B.reg(t).r30>=-.15,
 btcOffLow:t=>{const i=at(b4,t,4);return b4[i].c>B.ll(b4,i,60)*1.05},btcNearLow:t=>{const i=at(b4,t,4);return b4[i].c<=B.ll(b4,i,60)*1.05},
 newlowRecent:t=>{const i=at(b4,t,4);return B.ll(b4,i,30)<=B.ll(b4,i,120)&&b4[i].c>b4.e20[i]}};
module.exports={Q,at};
if(require.main===module||!isMainThread){
if(isMainThread){const N=10,names=Object.keys(F).filter(k=>!/^fib0.786|^base_4h/.test(k));let out=[],d=0;for(let w=0;w<N;w++)new Worker(__filename,{workerData:names.filter((_,i)=>i%N===w)}).on('message',m=>out.push(...m)).on('error',e=>console.log(e)).on('exit',()=>{if(++d<N)return;require('fs').writeFileSync(process.env.OUT||'train2.json',JSON.stringify(out));
 const med=a=>[...a].sort((p,q)=>p-q)[a.length>>1];const g={};for(const x of out)(g[x.q+' '+x.k]??=[]).push(x);
 const r=Object.entries(g).map(([k,v])=>{const ys={};for(const x of v)for(const [q,m] of x.y)(ys[q.slice(0,2)]??=[]).push(m);return{k,n:med(v.map(x=>x.n)),d:med(v.map(x=>x.days)),m:med(v.map(x=>x.m)),da:med(v.map(x=>x.dayavg)),pos:v.filter(x=>x.m>0).length/v.length,t:med(v.map(x=>x.t)),y:Object.entries(ys).map(([q,m])=>[q,med(m)])}}).filter(x=>x.d>=20&&x.n>=40);
 console.log(out.length,'tests');console.log('BASE');for(const x of r.filter(x=>/base/.test(x.k)))p(x);console.log('TOP all');for(const x of r.sort((a,b)=>b.t-a.t).slice(0,30))p(x);
 console.log('3/3 yrs');for(const x of r.filter(x=>x.y.length>=3&&x.y.every(z=>z[1]>0)).slice(0,30))p(x)});
 function p(x){console.log(x.k.padEnd(36),'n',x.n,'d',x.d,'med',x.m.toFixed(3),'t',x.t.toFixed(2),'day',x.da.toFixed(2),'pos',x.pos.toFixed(2),x.y.map(z=>z[0]+':'+z[1].toFixed(2)).join(' '))}}
else{const out=[];const XX=X.filter(x=>/^(5%|2atr4|struct)/.test(x.n));for(const k of workerData){const sig={};for(const a of B.L.COINS){sig[a]=F[k](a).filter(s=>{s.t=B.Dt[a].raw[s.i][0]+B.H;const g=B.reg(s.t);return s.t<CUT&&g&&g.tr==='down'&&g.vo==='high'});for(const s of sig[a])s.a4=a4(a,s)}
 for(const q in Q){const ok=new Map();const f=t=>{if(!ok.has(t))ok.set(t,Q[q](t));return ok.get(t)};const S={};for(const a in sig)S[a]=sig[a].filter(s=>f(s.t));for(const x of XX){const T=B.run(a=>S[a].map(x.mk),{}).filter(z=>z.t<CUT);const s=B.st(T);if(!s.n)continue;const y={};for(const z of T){const w=new Date(z.t).getUTCFullYear();(y[w]??=[0,0]);y[w][0]++;y[w][1]+=z.r}out.push({q,k,x:x.n,...s,y:Object.entries(y).map(([w,v])=>[w.slice(2),v[1]/v[0]])})}}}parentPort.postMessage(out)}}
