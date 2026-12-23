const B=require('./bt');const {F,X,a4}=require('./fam');const old=process.env.DD==='old';const E=Date.parse('2023-01-12');const out=[];
const go=(k,xs,lab,reg=g=>g.r30>.15)=>{const S={};for(const a of B.L.COINS){S[a]=F[k](a).filter(s=>{s.t=B.Dt[a].raw[s.i][0]+B.H;const g=B.reg(s.t);return g&&g.r30!=null&&(!old||s.t<E)&&reg(g)});for(const s of S[a])s.a4=a4(a,s)}
 for(const x of xs){const T=B.run(a=>S[a].map(X.find(z=>z.n===x).mk),{});out.push({k:lab||k,x,T:T.map(z=>({a:z.a,t:z.t,r:z.r,f:z.f,x:z.x}))})}};
const main='fib0.5_48_6_1h';go(main,X.filter(x=>!/^3%/.test(x.n)).map(x=>x.n));
for(const k of ['fib0.382_48_6_1h','fib0.618_48_6_1h','fib0.786_48_6_1h','fib0.5_48_4_1h','fib0.5_24_6_1h','fib0.5_24_4_1h','fib0.5_120_6_1h','fib0.5_12_4_4h','fib0.5_30_4_4h','base_1h'])go(k,['5%|2R|120h','2atr4|2R|120h']);
go(main,['5%|2R|120h','2atr4|2R|120h'],'main r30>10%',g=>g.r30>.10);go(main,['5%|2R|120h','2atr4|2R|120h'],'main r30 10-15%',g=>g.r30>.10&&g.r30<=.15);go(main,['5%|2R|120h','2atr4|2R|120h'],'main r30>20%',g=>g.r30>.20);
require('fs').writeFileSync(old?'u_old.json':'u_new.json',JSON.stringify(out));
