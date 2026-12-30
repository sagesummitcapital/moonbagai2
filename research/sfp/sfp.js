// Swing failure pattern: a confirmed, still-untouched swing low is taken out, then price closes back above it (mirrored for shorts via reciprocal prices).
// Fixed grid written before any result: 11 level/trigger pairs x 2 reclaim windows x 3 filters x 2 entries x 4 exits = 528 per side, 6 market types.
const side=process.env.SIDE,B=require(side==='short'?'./bts':'./bt'),fs=require('fs');const {H,D,Dt}=B,L=B.L;const {a4}=require(side==='short'?'./fams':'./fam');const old=process.env.DD==='old',END=old?Date.parse('2023-01-12'):Infinity;
const LV={'4h':[4*H,0,3,120],'1d':[D,0,3,120],'3d':[3*D,0,2,120],'1w':[7*D,4*D,2,104]};const TR={'1h':1,'4h':4,'1d':24};
const PAIRS=[['4h','1h'],['4h','4h'],['1d','1h'],['1d','4h'],['1d','1d'],['3d','1h'],['3d','4h'],['3d','1d'],['1w','1h'],['1w','4h'],['1w','1d']];
function lev(b1,[ms,off,k,age]){const o=[];for(const x of b1){const q=Math.floor((x.t-off)/ms)*ms+off;const l=o[o.length-1];if(!l||l.t!==q)o.push({t:q,l:x.l,tl:x.t});else if(x.l<l.l){l.l=x.l;l.tl=x.t}}const P=[];for(let i=k;i<o.length-k;i++){let ok=1;for(let j=1;j<=k;j++)if(o[i-j].l<=o[i].l||o[i+j].l<o[i].l)ok=0;if(ok)P.push({p:o[i].l,tl:o[i].tl,av:o[i+k].t+ms,ex:o[i+k].t+ms+age*ms})}return P}
function sigs(a,lt,tt){const n=TR[tt],b=Dt[a][n],P=lev(Dt[a][1],LV[lt]);if(!b.obv){let s=0;b.obv=b.map((x,i)=>s+=i?Math.sign(x.c-b[i-1].c)*x.v:0);b.ix=new Map(b.map((x,i)=>[x.t,i]))}
 const out=[];let act=[],pend=[],p=0;for(let i=60;i<b.length;i++){const x=b[i],e=x.t+n*H;while(p<P.length&&P[p].av<=x.t)act.push(P[p++]);let hit=null,first=1;const keep=[];
  for(const v of pend){if(x.c>v.p){if(!hit||v.p>hit.p){hit=v;first=0}}else if(i-v.s<2)keep.push(v)}
  const na=[];for(const v of act){if(v.ex<x.t)continue;if(x.l<v.p){if(x.c>v.p){if(!hit||v.p>hit.p||!first){hit=v;first=1}}else keep.push({...v,s:i})}else na.push(v)}act=na;pend=keep;
  if(!hit||b.atr[i]==null)continue;let low=x.l,li=i;for(let j=i-2;j<=i;j++)if(b[j].l<low&&!first){low=b[j].l;li=j}
  const pi=b.ix.get(Math.floor(hit.tl/(n*H))*n*H);const rd=pi>20&&b.rsi[li]>b.rsi[pi]+3,od=pi!=null&&b.obv[li]>b.obv[pi];
  out.push({i:x.i,p:hit.p,low,atr:b.atr[i],first,rd,od,t:e})}return out}
const EX=[];for(const st of ['wick','5%'])for(const [R,h] of [[2,120],[3,240]])EX.push([`${st}|${R}R|${h}h`,st,R,h]);
const out=[];const REG=['down/high','down/low','up/high','up/low','chop/high','chop/low'];
for(const [lt,tt] of PAIRS){const S={};for(const a of L.COINS)S[a]=sigs(a,lt,tt).filter(s=>s.t<END);
 for(const rc of [1,3])for(const f of ['none','rsi','obv'])for(const en of ['mkt','lim'])for(const [xn,st,R,h] of EX){const G={};for(const a of L.COINS)G[a]=S[a].filter(s=>(rc===3||s.first)&&(f==='none'||(f==='rsi'?s.rd:s.od))).map(s=>({i:s.i,lim:en==='mkt'?null:s.p,R,hold:h,valid:24,stop:st==='5%'?(side==='short'?e=>e/1.05:e=>e*.95):e=>Math.min(e*.99,s.low-.25*s.atr)}));
  for(const rg of REG){const T=B.run(a=>G[a],{reg:g=>g.tr+'/'+g.vo===rg});out.push({k:`${lt}>${tt} rc${rc} ${f} ${en}`,x:xn,rg,T:T.map(z=>[z.t,+z.r.toFixed(4),z.a,z.x])})}}}
fs.writeFileSync(`sfp/${side}_${old?'old':'new'}.json`,JSON.stringify(out));console.log(side,old?'old':'new',out.length,out.reduce((s,x)=>s+x.T.length,0))
