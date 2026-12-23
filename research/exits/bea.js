// summarise be/out.json: change in R per trade against leaving the stop alone. 2023-2025 first, 2026 separate.
const O=JSON.parse(require('fs').readFileSync('be/out.json')),Y=Date.parse('2026-01-01');const VS=['BE .3','BE .5','BE .75','BE 1','BE 1.5','TP 1R'];
const av=(a,f)=>a.reduce((s,z)=>s+f(z),0)/a.length;
const pt=(a,f)=>{const m=av(a,f),g={};for(const z of a){const k=Math.floor(z.t/864e5);g[k]=(g[k]||0)+f(z)-m}let v=0;for(const k in g)v+=g[k]**2;return m/(Math.sqrt(v)/a.length)};
const rng=(a,v)=>{const lo=z=>z.v[v][0]-z.v.base[0],hi=z=>z.v[v][1]-z.v.base[0];return `${av(a,lo).toFixed(2)}(${pt(a,lo).toFixed(1)})..${av(a,hi).toFixed(2)}(${pt(a,hi).toFixed(1)})`};
const grp={};for(const z of O){(grp[z.k+' '+z.s]??=[]).push(z);if(z.q)(grp[z.k+' '+z.s+' *own mkt']??=[]).push(z)}
for(const L of ['pre','2026']){console.log('\n== '+(L==='pre'?'2023-2025':'2026')+'  change vs stop alone: pessimistic(t)..optimistic(t)');
 for(const k of Object.keys(grp).sort()){const a=grp[k].filter(z=>(z.t<Y)===(L==='pre'));if(a.length<15)continue;console.log(k.padEnd(31),'n',String(a.length).padEnd(5),'base',av(a,z=>z.v.base[0]).toFixed(2).padStart(5),'|',VS.map(v=>v+' '+rng(a,v)).join(' | '))}
 const a=O.filter(z=>z.q&&(z.t<Y)===(L==='pre'));console.log('ALL in own market'.padEnd(31),'n',a.length,'base',av(a,z=>z.v.base[0]).toFixed(2),'|',VS.map(v=>v+' '+rng(a,v)).join(' | '))}
const ex=(k)=>{const o={};for(const z of grp[k]){const q=z.v.base[2]+'>'+z.v['BE .5'][2];o[q]=(o[q]||0)+1}console.log(k,'exit change with BE .5:',JSON.stringify(o))};
['rf4h_pump short *own mkt','rf1h_pump short *own mkt','pb1h_long long *own mkt','fbo4h_short short'].forEach(k=>grp[k]&&ex(k));
