const fs=require('fs');
// bts.js: signals on reciprocal prices, execution on real prices, short side
let b=fs.readFileSync('bt.js','utf8');
b=b.replace("const h=L.load(a);const m1=L.agg(h,1);Dt[a]={raw:h,","const h=L.load(a);const inv=h.map(k=>[k[0],1/k[1],1/k[3],1/k[2],1/k[4],k[5]]);const m1=L.agg(inv,1);Dt[a]={raw:h,").replace("4:ind(L.agg(h,4)),24:ind(L.agg(h,24))","4:ind(L.agg(inv,4)),24:ind(L.agg(inv,24))");
b=b.replace(/function sim\(a,s\)\{[\s\S]*?\nfunction run/,`function sim(a,s){const b=Dt[a].raw;let i=s.i+1;if(i>=b.length)return null;let e,f;const L0=s.lim==null?null:1/s.lim;const S=x=>1/s.stop(1/x);
 if(L0==null){e=b[i][1];f=i}else{e=L0;const tpx=e-(S(e)-e)*s.R;for(;;i++){if(i>=b.length)return {open:1,x:b.length};if(i>s.i+s.valid)return {x:i};if(b[i][2]>=e*1.0005){f=i;break}if(b[i][3]<=tpx&&i>s.i+1)return {x:i}}}
 const st=S(L0??e);if(b[f][1]>e)e=b[f][1];const u=st-e;if(!(u>0)||u/e<0.004||u/e>0.35)return {x:f};const tp=e-u*s.R;let r,x,o;if(tp<=0)return {x:f};
 for(let j=f;;j++){if(j>=b.length)return {open:1,x:j,e,f};const k=b[j];
  if(k[2]>=st){r=-1-(j>f&&k[1]>st?(k[1]-st)/u:0);x=j;o='stop';break}
  if((j>f||L0==null)&&k[3]<=tp){r=s.R;x=j;o='tp';break}
  if(j-f>=s.hold){r=(e-k[4])/u;x=j;o='time';break}}
 const cost=(L0==null?.0011:.0002)+(o==='tp'?.0002:.0011);return {r:r-cost*e/u,x,f,e,st,o,t:b[f][0],p:b[s.i][0]+H,u:u/e}}
function run`);fs.writeFileSync('bts.js',b);
fs.writeFileSync('fams.js',fs.readFileSync('fam.js','utf8').replace("require('./bt')","require('./bts')"));
// scan.js: per era, any side/regime
fs.writeFileSync('scan.js',`const side=process.env.SIDE||'short';const B=require(side==='short'?'./bts':'./bt');const {F,X,a4}=require(side==='short'?'./fams':'./fam');const {isMainThread,Worker,workerData,parentPort}=require('worker_threads');
const old=process.env.DD==='old';const FROM=Date.parse(process.env.FROM||'2000-01-01'),TO=Date.parse(process.env.TO||(old?'2023-01-12':'2026-01-01'));const RG=process.env.RG||'down/high';const okR=g=>g&&(g.tr+'/'+g.vo)===RG;
const b4=B.Dt.BTC[4];const at=(b,t,h)=>{let lo=0,hi=b.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(b[m].t+h*B.H<=t)lo=m;else hi=m-1}return lo};
const Q={all:()=>1,with20:t=>{const i=at(b4,t,4);return b4[i].c>b4.e20[i]},against20:t=>{const i=at(b4,t,4);return b4[i].c<b4.e20[i]},offExt:t=>{const i=at(b4,t,4);return b4[i].c>B.ll(b4,i,60)*1.05},nearExt:t=>{const i=at(b4,t,4);return b4[i].c<=B.ll(b4,i,60)*1.05}};
if(isMainThread){const N=10,names=process.env.PICK?[...new Set(process.env.PICK.split(',').map(x=>x.split(' ')[1]))]:Object.keys(F);let out=[],d=0;for(let w=0;w<N;w++)new Worker(__filename,{workerData:names.filter((_,i)=>i%N===w)}).on('message',m=>out.push(...m)).on('error',e=>console.log(e)).on('exit',()=>{if(++d===N){require('fs').writeFileSync(process.env.OUT,JSON.stringify(out));console.log(process.env.OUT,out.length)}})}
else{const out=[];const XX=X.filter(x=>/^(5%|2atr4|struct)/.test(x.n));for(const k of workerData){const sig={};for(const a of B.L.COINS){sig[a]=F[k](a).filter(s=>{s.t=B.Dt[a].raw[s.i][0]+B.H;return s.t>=FROM&&s.t<TO&&okR(B.reg(s.t))});for(const s of sig[a])s.a4=a4(a,s)}
 for(const q in Q){const m=new Map();const f=t=>{if(!m.has(t))m.set(t,Q[q](t));return m.get(t)};const S={};for(const a in sig)S[a]=sig[a].filter(s=>f(s.t));for(const x of XX){const T=B.run(a=>S[a].map(x.mk),{}).filter(z=>z.t<TO);const s=B.st(T);if(!s.n)continue;const y={};for(const z of T){const w=new Date(z.t).getUTCFullYear();(y[w]??=[0,0]);y[w][0]++;y[w][1]+=z.r}out.push({q,k,x:x.n,...s,y:Object.entries(y).map(([w,v])=>[w.slice(2),v[1]/v[0],v[0]])})}}}parentPort.postMessage(out)}
`);
let m=fs.readFileSync('merge.js','utf8').replace("L('s_old.json'),B=L('s_new.json')","L(process.argv[2]),B=L(process.argv[3])");fs.writeFileSync('merge2.js',m);
