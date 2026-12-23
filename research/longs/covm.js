// freeze: per market type and side, families positive in both eras (median over 27 exits); top 2 by pooled t of their best-supported exit rule
const fs=require('fs');const med=a=>[...a].sort((p,q)=>p-q)[a.length>>1];const frozen=[];let tests=0;
const L=f=>{const g={};for(const x of JSON.parse(fs.readFileSync(f))){tests++;(g[x.k]??={})[x.x]=x}return g};
for(const sd of ['long','short'])for(const rg of ['down/low','chop/high','chop/low','up/high','up/low']){const n=rg.replace('/','_');const A=L(`c_${sd}_${n}_old.json`),B=L(`c_${sd}_${n}_new.json`);const R=[];
 for(const k in A)if(B[k]){const xs=Object.keys(A[k]).filter(x=>B[k][x]);if(xs.length<20)continue;const C=xs.map(x=>{const a=A[k][x],b=B[k][x],N=a.n+b.n,m=(a.m*a.n+b.m*b.n)/N,se=Math.sqrt((a.m/a.t*a.n)**2+(b.m/b.t*b.n)**2)/N;return{x,N,m,t:m/se,a,b}});const f=(q,p)=>med(C.map(c=>c[q][p]));R.push({k,n1:f('a','n'),m1:f('a','m'),n2:f('b','n'),m2:f('b','m'),d:f('a','days')+f('b','days'),t:med(C.map(c=>c.t)),C})}
 const base=R.find(r=>r.k==='base_1h');const ok=R.filter(r=>!/base/.test(r.k)&&r.n1>=25&&r.n2>=25&&r.m1>.08&&r.m2>.08&&r.t>=1.5).sort((a,b)=>b.t-a.t);
 console.log(`\n${sd} ${rg} base ${base?.m1.toFixed(2)}/${base?.m2.toFixed(2)} candidates ${ok.length}`);for(const r of ok.slice(0,6)){const b=r.C.filter(c=>c.a.m>0&&c.b.m>0).sort((p,q)=>q.t-p.t)[0];console.log('  ',r.k.padEnd(24),`old n${r.n1} ${r.m1.toFixed(2)} new n${r.n2} ${r.m2.toFixed(2)} t${r.t.toFixed(2)} best ${b.x} ${b.m.toFixed(2)} t${b.t.toFixed(1)}`)}
 for(const r of ok.slice(0,3)){const b=r.C.filter(c=>c.a.m>0&&c.b.m>0).sort((p,q)=>q.t-p.t)[0];frozen.push({sd,rg,k:r.k,x:b.x})}}
fs.writeFileSync('frozen.json',JSON.stringify(frozen));console.log('\ntests',tests,'frozen',frozen.length)
