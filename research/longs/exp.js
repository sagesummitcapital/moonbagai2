const fs=require('fs');const L=require('./lib');const R=L.regime();const D=864e5;let o=[],q=[];const T=JSON.parse(fs.readFileSync('trades_25.json')).sort((a,b)=>a.t-b.t);
const by={};for(const z of T){const g=R.get(Math.floor(z.p/D)*D);(by[g.tr+'/'+g.vo]??=[]).push(z.r)}for(const k in by)console.log(k,by[k].length,(by[k].reduce((a,b)=>a+b)/by[k].length).toFixed(3));
for(const z of T){o=o.filter(x=>x.e>z.t);if(o.length<2){o.push(z);q.push(z)}}const C=L.COINS;
console.log(q.length,q.reduce((s,z)=>s+z.r,0)/q.length);const pr=x=>+x.toPrecision(6);
fs.writeFileSync('long190.txt',q.map(z=>[C.indexOf(z.a)+1,z.t/36e5,Math.round((z.e-z.t)/36e5),Math.round(z.r*100)].join(',')).join(';'));
const csv=(f,r)=>fs.writeFileSync(f,'coin,filled_at,entry,stop,r_net\n'+r.map(z=>[z.a,new Date(z.t).toISOString(),pr(z.e2||z.e),pr(z.st),z.r.toFixed(3)].join(',')).join('\n')+'\n');
csv('pb1h_long_trades.csv',T);const f=x=>JSON.parse(fs.readFileSync(x)).find(z=>z.k==='reclaim3_42_4h'&&z.x==='5%|3R|240h'&&z.rn==='dh').T;csv('fbo4h_short_trades.csv',[...f('q_old.json'),...f('q_new.json')].sort((a,b)=>a.t-b.t));
const b=Object.fromEntries(C.map((a,i)=>[a,i]));
