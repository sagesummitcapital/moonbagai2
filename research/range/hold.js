// frozen before opening 2026 (see README). one rule per family and market, plus the best near-miss for the current market
const{V,st,f,T}=require('./pick');const FZ=[['R|sr|-1|1.5|3R|48','uplow'],['R|sr|-1|1.5|3R|48','all'],['R|sr|-1|1.5|3R|48','downhigh'],['F|sr|1|2|2R','uphigh'],['R|d5|1|1.5|3R|48','all'],['B|d5|-1|0.5|3R','downlow']];
for(const[k,r]of FZ){const v=V[k].filter(x=>r==='all'||x[1]===r).sort((a,b)=>a[0]-b[0]);const h=v.filter(x=>x[0]>=T);
 console.log('\n'+k,r);console.log('  before 2026',f(st(v.filter(x=>x[0]<T))),'| 2026 UNSEEN',h.length?f(st(h)):'no trades','on',new Set(h.map(x=>Math.floor(x[0]/864e5))).size,'days');
 const y={};for(const x of v){const q=new Date(x[0]).getUTCFullYear();(y[q]=y[q]||[]).push(x)}console.log('  ',Object.keys(y).map(q=>q+' '+st(y[q]).m.toFixed(2)+'/'+y[q].length).join('  '));
 const b=v.filter(x=>x[3]==='BTC');if(b.length)console.log('  BTC only',f(st(b)));
 const last=v.filter(x=>x[0]>=Date.parse('2026-10-01'));if(last.length)console.log('  since Oct 2026',f(st(last)));
 // neighbours on 2026
 const [F,d,s]=k.split('|');const nb=Object.keys(V).filter(z=>z.startsWith(`${F}|${d}|${s}|`)).map(z=>st(V[z].filter(x=>x[0]>=T&&(r==='all'||x[1]===r)))).filter(o=>o.n>9);console.log('  2026 same family: ',nb.filter(o=>o.m>0).length,'of',nb.length,'positive')}
