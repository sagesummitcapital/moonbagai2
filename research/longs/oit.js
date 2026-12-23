// Open interest / positioning event test. Fixed list written before looking at results. SIDE, DD env. Writes oi/res_<side>_<era>.json
const side=process.env.SIDE,B=require(side==='short'?'./bts':'./bt'),L=B.L,fs=require('fs');const {H,D}=B;const P=B.Dt;
const Lg=require('./bt');const era=process.env.DD==='old'?'old':'new';const END=era==='old'?Date.parse('2023-01-12'):Infinity;
const EX=[['5%/2R/120h',{p:.05},2,120],['5%/3R/240h',{p:.05},3,240],['2atr4/2R/120h',{a:2},2,120]];
const ev={};// event -> coin -> [idx1h]
const add=(k,c,i)=>((ev[k]??={})[c]??=[]).push(i);
const cov={};
for(const c of L.COINS){const f='oi/h/'+c+'.json';if(!fs.existsSync(f))continue;const O=JSON.parse(fs.readFileSync(f));const m=new Map(O.map(x=>[x[0],x]));const raw=P[c].raw,b4=Lg.Dt[c][4];
 const S=[];for(let j=0;j<b4.length;j++){const i=b4[j].i,t=raw[i][0];if(t+H>END)break;const o=m.get(t);if(!o||!(o[1]>0))continue;const r={i,t};
  for(const n of [4,24,72]){const q=m.get(t-n*H);const pi=i-n;if(q&&q[1]>0&&pi>=0){r['o'+n]=Math.log(o[1]/q[1]);r['p'+n]=Math.log(raw[i][4]/raw[pi][4])}
   let s=0,k=0;for(let u=0;u<n;u++){const z=m.get(t-u*H);if(z&&z[6]!=null){s+=z[6];k++}}if(k>=n*.8)r['t'+n]=s/k}
  r.g=o[5]>0?o[5]:undefined;r.tp=o[4]>0?o[4]:undefined;r.dv=r.g&&r.tp?Math.log(r.tp/r.g):undefined;S.push(r)}
 cov[c]=[S.length&&new Date(S[0].t).toISOString().slice(0,10),S.length];
 const W=540,keys=['o4','o24','o72','p4','p24','p72','t4','t24','t72','g','tp','dv'];// trailing 90 days of 4h readings, current one excluded
 for(let j=W;j<S.length;j++){const r=S[j],pr={};for(const k of keys){if(r[k]===undefined)continue;let lo=0,n=0;for(let u=j-W;u<j;u++){const v=S[u][k];if(v===undefined)continue;n++;if(v<r[k])lo++}if(n>=360)pr[k]=lo/n}
  r.pr=pr;for(const q of [.9,.97]){const hi=k=>pr[k]>=q,lo=k=>pr[k]<=1-q;const nq=' q'+q;
   for(const n of [4,24,72]){const p='p'+n,o='o'+n,l=' '+n+'h'+nq;
    if(lo(p)){add('CTRL drop'+l,c,r.i);if(lo(o))add('drop+OI falls'+l,c,r.i);if(pr[o]>=.8)add('drop+OI rises'+l,c,r.i)}
    if(hi(p)){add('CTRL rally'+l,c,r.i);if(lo(o))add('rally+OI falls'+l,c,r.i);if(pr[o]>=.8)add('rally+OI rises'+l,c,r.i)}
    if(hi(o)&&pr[p]>.3&&pr[p]<.7)add('flat+OI rises'+l,c,r.i);
    if(hi('t'+n))add('taker buy extreme'+l,c,r.i);if(lo('t'+n))add('taker sell extreme'+l,c,r.i)}
   for(const [k,w] of [['g','crowd'],['tp','top traders'],['dv','top minus crowd']]){if(hi(k))add(w+' long'+nq,c,r.i);if(lo(k))add(w+' short'+nq,c,r.i)}}}
 fs.writeFileSync('oi/pr_'+era+'_'+c+'.json',JSON.stringify(S.filter(x=>x.pr).map(x=>[x.t,x.pr])))}
const out=[];for(const k of Object.keys(ev))for(const [xn,s0,R,hold] of EX){const gen=c=>{const a4=new Map(Lg.Dt[c][4].map((x,j)=>[x.i,Lg.Dt[c][4].atr[j]]));return (ev[k][c]||[]).filter(i=>s0.p||a4.get(i)>0).map(i=>{const w=e=>s0.p?e*s0.p:s0.a*a4.get(i);return{i,lim:null,R,hold,valid:1,stop:side==='short'?y=>1/(1/y+w(1/y)):e=>e-w(e)}})};
 for(const rg of ['down/high','any']){const T=B.run(gen,{reg:g=>rg==='any'||(g.tr+'/'+g.vo)===rg}).filter(z=>z.t<END);out.push({k,x:xn,rg,T:T.map(z=>[z.t,+z.r.toFixed(4),z.a])})}}
fs.writeFileSync(`oi/res_${side}_${era}.json`,JSON.stringify(out));if(side==='long')console.log(era,JSON.stringify(cov));console.log(side,era,out.length)
