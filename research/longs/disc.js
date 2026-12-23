const B=require('./bt');const {F,X,a4}=require('./fam');const {isMainThread,Worker,workerData,parentPort}=require('worker_threads');
const CUT=Date.parse('2026-01-01');const isR=g=>g.tr==='down'&&g.vo==='high';
if(isMainThread){const N=Math.min(10,require('os').cpus().length-2);const names=Object.keys(F);let out=[],d=0;const t0=Date.now();for(let w=0;w<N;w++){new Worker(__filename,{workerData:names.filter((_,i)=>i%N===w)}).on('message',m=>out.push(...m)).on('error',e=>console.log(e)).on('exit',()=>{if(++d===N){require('fs').writeFileSync('train.json',JSON.stringify(out));console.log(out.length,'variants',names.length,'fams',(Date.now()-t0)/1e3,'s');
 const f=x=>`${x.k.padEnd(24)} ${x.x.padEnd(16)} n${x.n} d${x.days} avg ${x.m.toFixed(3)} t${x.t.toFixed(2)} day ${x.dayavg.toFixed(2)} yrs ${x.y.map(z=>z[0]+':'+z[1].toFixed(2)).join(' ')}`;
 const base=out.filter(x=>x.k.startsWith('base'));console.log('BASE\n'+base.filter(x=>x.x.includes('120h')).map(f).join('\n'));
 const fam={};for(const x of out)if(x.n>=30&&x.days>=15){(fam[x.k]??=[]).push(x)}
 const rk=Object.entries(fam).map(([k,v])=>({k,med:v.map(x=>x.m).sort((a,b)=>a-b)[v.length>>1],best:v.sort((a,b)=>b.t-a.t)[0]})).sort((a,b)=>b.med-a.med);
 console.log('FAMILY by median over 24 exits');for(const r of rk.slice(0,40))console.log(r.med.toFixed(3),f(r.best))}})}}
else{const out=[];for(const k of workerData){const sig={};for(const a of B.L.COINS){sig[a]=F[k](a).filter(s=>{const t=B.Dt[a].raw[s.i][0]+B.H;if(t>=CUT)return false;const g=B.reg(t);return g&&isR(g)});for(const s of sig[a])s.a4=a4(a,s)}
 for(const x of X){const T=B.run(a=>sig[a].map(x.mk),{}).filter(z=>z.t<CUT);const s=B.st(T);if(!s.n)continue;const y={};for(const z of T){const q=new Date(z.t).getUTCFullYear();(y[q]??=[0,0]);y[q][0]++;y[q][1]+=z.r}out.push({k,x:x.n,...s,y:Object.entries(y).map(([q,v])=>[q.slice(2)+'('+v[0]+')',v[1]/v[0]])})}}parentPort.postMessage(out)}
