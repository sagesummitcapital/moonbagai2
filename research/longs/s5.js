const fs=require('fs');const B=require('./bts');const {F,X,a4}=require('./fams');const old=process.env.DD==='old';const E=Date.parse('2023-01-12');
const fu={};if(!old)for(const a of B.L.COINS)fu[a]=JSON.parse(fs.readFileSync(`fund/${a}.json`));
const DH=g=>g.tr==='down'&&g.vo==='high';const out=[];
const go=(k,x,reg,rn)=>{const S={};for(const a of B.L.COINS){S[a]=F[k](a).filter(s=>{s.t=B.Dt[a].raw[s.i][0]+B.H;const g=B.reg(s.t);return g&&g.tr&&(!old||s.t<E)&&reg(g)});for(const s of S[a])s.a4=a4(a,s)}
 const T=B.run(a=>S[a].map(X.find(z=>z.n===x).mk),{});for(const z of T){const r=B.Dt[z.a].raw;z.end=r[Math.min(z.x,r.length-1)][0]+B.H;let c=0;if(!old)for(const [t,q] of fu[z.a])if(t>z.t&&t<z.end)c+=q;z.r+=c/z.u}out.push({k,x,rn,T:T.map(z=>({a:z.a,t:z.t,r:z.r,end:z.end,e:z.e,st:z.st,u:z.u,o:z.o,p:z.p}))})};
for(const k of ['reclaim3_42_4h','reclaim3_20_4h','reclaim3_120_4h','reclaim42_4h','reclaim120_4h','reclaim3_168_1h','base_1h'])for(const x of ['5%|2R|120h','5%|3R|240h','2atr4|2R|120h'])go(k,x,DH,'dh');
for(const [rn,f] of [['down/low',g=>g.tr==='down'&&g.vo==='low'],['chop/high',g=>g.tr==='chop'&&g.vo==='high'],['chop/low',g=>g.tr==='chop'&&g.vo==='low'],['up/high',g=>g.tr==='up'&&g.vo==='high'],['up/low',g=>g.tr==='up'&&g.vo==='low']])go('reclaim3_42_4h','5%|3R|240h',f,rn);
fs.writeFileSync(old?'q_old.json':'q_new.json',JSON.stringify(out));
