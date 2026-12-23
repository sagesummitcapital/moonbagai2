const fs=require('fs');const V={};for(const f of fs.readdirSync('out').filter(f=>f.startsWith('tr_'))){const a=f.slice(3,-5),j=JSON.parse(fs.readFileSync('out/'+f));for(const k in j)for(const t of j[k])(V[k]=V[k]||[]).push([t[0],t[1],t[2],a,t[3]])}
const T=Date.parse('2026-01-01'),T2=Date.parse('2023-01-12');
const st=v=>{const g=new Map();let s=0;for(const x of v){s+=x[2];const d=Math.floor(x[0]/864e5),q=g.get(d)||[0,0];q[0]+=x[2];q[1]++;g.set(d,q)}const n=v.length,m=s/n;let q=0;for(const[u,c]of g.values())q+=(u-m*c)**2;return{n,m,t:n>1?m*n/Math.sqrt(q):0}};
const f=o=>`${o.m>=0?'+':''}${o.m.toFixed(3)}R/${o.n} t${o.t.toFixed(1)}`;module.exports={V,st,f,T,T2};
if(require.main===module){const K=['all','downhigh','downlow','chophigh','choplow','uphigh','uplow'];let n=0;const P=[],fam={};
for(const k in V)for(const u of ['ALL','BTC'])for(const r of K){const v=V[k].filter(x=>(u==='ALL'||x[3]==='BTC')&&(r==='all'||x[1]===r)),A=v.filter(x=>x[0]<T2),B=v.filter(x=>x[0]>=T2&&x[0]<T),pre=v.filter(x=>x[0]<T),h=v.filter(x=>x[0]>=T);if(pre.length<(u==='BTC'?30:60))continue;n++;const s=st(pre);
 if(r==='all'){const q=k.split('|'),z=`${u} ${q[0]} ${q[1]} ${q[2]>0?'long':'short'}`;(fam[z]=fam[z]||[]).push(s.m)}
 P.push({k,u,r,s,A:st(A),B:st(B),h,ok:s.m>=.1&&s.t>=2.5&&A.length>=15&&B.length>=15&&st(A).m>0&&st(B).m>0})}
console.log('tests',n,'variants',Object.keys(V).length,'positive avg',P.filter(p=>p.s.m>0).length,'pass pre-2026',P.filter(p=>p.ok).length);
console.log('\nfamily averages, all markets, before 2026 (F fade edge, B buy/sell break, R retest, V failed break)');for(const z in fam)console.log(z.padEnd(24),'best',Math.max(...fam[z]).toFixed(3),'mean',(fam[z].reduce((a,b)=>a+b)/fam[z].length).toFixed(3));
console.log('\npassers (2026 NOT shown), by market');const g={};for(const p of P.filter(p=>p.ok).sort((a,b)=>b.s.t-a.s.t)){const q=`${p.u} ${p.r}`;(g[q]=g[q]||[]).push(p)}for(const q in g){console.log(q,g[q].length);for(const p of g[q].slice(0,6))console.log('   ',p.k.padEnd(24),f(p.s),'| 2017-22',f(p.A),'| 2023-25',f(p.B))}
console.log('\nbest in downhigh regardless of bar');for(const p of P.filter(p=>p.r==='downhigh').sort((a,b)=>b.s.t-a.s.t).slice(0,8))console.log('   ',p.u,p.k.padEnd(24),f(p.s),'| 2017-22',f(p.A),'| 2023-25',f(p.B))}
