// pick on data before 2026 only; REVEAL=1 shows 2026 for the frozen picks
const fs=require('fs'),Y=Date.parse('2026-01-01');const {st}=require('./bt');
const get=(s,e)=>JSON.parse(fs.readFileSync(`oi/res_${s}_${e}.json`));const s3=T=>{const z=st(T.map(([t,r])=>({t,r})));return z.n?`${z.m.toFixed(3)}/${z.n} t${(z.t||0).toFixed(1)}`:'-'};
const m=T=>T.length?T.reduce((a,x)=>a+x[1],0)/T.length:0;let all=0;const picks=[],rows=[];
for(const s of ['long','short']){const N=get(s,'new'),O=new Map(get(s,'old').map(x=>[x.k+x.x+x.rg,x.T]));for(const r of N){all++;const o=O.get(r.k+r.x+r.rg)||[],a=r.T.filter(x=>x[0]<Y),b=r.T.filter(x=>x[0]>=Y);const z=[...o,...a];const S=st(z.map(([t,q])=>({t,r:q})));rows.push({s,...r,o,a,b,z,S});}}
rows.sort((x,y)=>(y.S.t||0)-(x.S.t||0));for(const r of rows){if(r.z.length>=60&&m(r.z)>=.1&&r.S.t>=2.5&&m(r.o)>0&&m(r.a)>0)picks.push(r)}
console.log('tests',all,'picks',picks.length);for(const r of picks.slice(0,30))console.log(r.s,'|',r.k,'|',r.x,'|',r.rg,'| pre',s3(r.z),'| 20-22',s3(r.o),'| 23-25',s3(r.a),process.env.REVEAL?'| 2026 '+s3(r.b):'');
const cmp=rows.filter(r=>r.x==='5%/2R/120h'&&/24h q0.9$|CTRL.*24h q0.9$/.test(r.k));console.log('\nprice-only control vs OI (24h, q0.9)');for(const r of cmp)console.log(r.s,'|',r.k,'|',r.rg,'|',s3(r.z));
console.log('\ndown/high best 12 pre-2026');rows.filter(r=>r.rg==='down/high'&&r.z.length>=60).slice(0,12).forEach(r=>console.log(r.s,'|',r.k,'|',r.x,'|',s3(r.z)));
