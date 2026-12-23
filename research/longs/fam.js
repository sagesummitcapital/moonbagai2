const {Dt,ll,hh}=require('./bt');
// each family: name -> (a)=>[{i,tf idx k, lim, struct}] ; stops/exits applied after
const F={};const each=(a,tf,f)=>{const b=Dt[a][tf],o=[];for(let i=180;i<b.length;i++){if(b.atr[i]==null)continue;const r=f(b,i);if(r)o.push({i:b[i].i,lim:r.lim??null,low:r.low,atr:b.atr[i],tf})}return o};
const each24=(a,f)=>{const b=Dt[a][24],o=[];for(let i=45;i<b.length;i++){if(b.atr[i]==null)continue;const r=f(b,i);if(r)o.push({i:b[i].i,lim:null,low:r.low,atr:b.atr[i]/2,tf:4})}return o};
const btc=(b,i)=>b.bi[i]==null?null:Dt.BTC;
for(const tf of [1,4]){const n=tf+'h';
 for(const k of [1,2,3])F[`dip${k}atr_${n}`]=a=>each(a,tf,(b,i)=>({lim:b[i].c-k*b.atr[i],low:b[i].c-k*b.atr[i]-b.atr[i]}));
 for(const w of (tf===1?[48,120]:[20,60]))for(const q of [0,0.5,1])F[`belowlow${w}_${q}_${n}`]=a=>each(a,tf,(b,i)=>{const l=ll(b,i,w)-q*b.atr[i];return b[i].c-l<4*b.atr[i]&&b[i].c>l?{lim:l,low:l-b.atr[i]}:null});
 for(const w of (tf===1?[24,48,120]:[12,30]))for(const mult of [4,6])for(const f of [.382,.5,.618,.786])F[`fib${f}_${w}_${mult}_${n}`]=a=>each(a,tf,(b,i)=>{// swing: low before high in window
   let hi=i;for(let j=i-w+1;j<=i;j++)if(b[j].h>b[hi].h)hi=j;let lo=hi;for(let j=Math.max(0,hi-w);j<=hi;j++)if(b[j].l<b[lo].l)lo=j;const rg=b[hi].h-b[lo].l;if(rg<mult*b.atr[i]||hi===i)return null;const l=b[hi].h-f*rg;let m=1e18;for(let j=hi+1;j<=i;j++)m=Math.min(m,b[j].l);return m>l?{lim:l,low:b[lo].l}:null});
 for(const k of [1.5,2.5])F[`origin${k}_${n}`]=a=>{let act=null;return each(a,tf,(b,i)=>{if(b[i].c-b[i].o>k*b.atr[i-1]&&b[i].c>hh(b,i-1,6))act={l:b[i].o,low:Math.min(b[i].l,b[i-1].l),i};if(!act||i-act.i>(tf===1?48:24)||i===act.i&&0)return null;if(b[i].l<=act.l){if(i>act.i){act=null;return null}}return{lim:act.l,low:act.low}})};
 for(const w of (tf===1?[24,72,168]:[20,42,120]))F[`reclaim${w}_${n}`]=a=>each(a,tf,(b,i)=>{const l=ll(b,i-1,w);return b[i].l<l&&b[i].c>l&&b[i].c>b[i].o?{low:b[i].l}:null});
 for(const w of (tf===1?[24,72,168]:[20,42,120]))F[`reclaim3_${w}_${n}`]=a=>each(a,tf,(b,i)=>{const l=ll(b,i-3,w);const m=ll(b,i,3);return m<l-0.5*b.atr[i]&&b[i].c>l&&b[i-1].c<=l?{low:m}:null});
 for(const [h,x] of (tf===1?[[6,.06],[24,.08],[24,.12],[72,.15]]:[[6,.08],[6,.12],[18,.15],[42,.2]])){F[`crash${h}_${x}_${n}`]=a=>each(a,tf,(b,i)=>b[i].c/b[i-h].c-1<-x?{low:ll(b,i,3)}:null);
  F[`crashrev${h}_${x}_${n}`]=a=>each(a,tf,(b,i)=>{let q=0;for(let j=i-3;j<i;j++)if(b[j].c/b[j-h].c-1<-x)q=1;return q&&b[i].c>b[i-1].h?{low:ll(b,i,6)}:null})}
 for(const r of [20,25,30])F[`rsi${r}up_${n}`]=a=>each(a,tf,(b,i)=>b.rsi[i-1]<r&&b.rsi[i]>=r?{low:ll(b,i,6)}:null);
 F[`bbre_${n}`]=a=>each(a,tf,(b,i)=>b.sd[i-1]&&b[i-1].c<b.sd[i-1][0]-2.2*b.sd[i-1][1]&&b[i].c>b[i-1].c?{low:ll(b,i,6)}:null);
 for(const w of (tf===1?[24,72,168]:[20,42,90]))F[`bo${w}_${n}`]=a=>each(a,tf,(b,i)=>b[i].c>hh(b,i-1,w)&&b[i-1].c<=hh(b,i-2,w)?{low:ll(b,i,12)}:null);
 for(const w of (tf===1?[72,168]:[42]))for(const x of [.05,.1])F[`rsbo${w}_${x}_${n}`]=a=>a==='BTC'?[]:each(a,tf,(b,i)=>{const j=b.bi[i];if(j==null||j<w||i<w)return null;const B=Dt.BTC[tf];return b[i].c/b[i-w].c-B[j].c/B[j-w].c>x&&b[i].c>hh(b,i-1,tf===1?24:20)?{low:ll(b,i,12)}:null});
 // relative strength pullback: leads BTC and BTC dips, limit 1 atr below
 for(const w of (tf===1?[72,168]:[42]))for(const x of [.05,.1])for(const k of [1,2])F[`rspull${w}_${x}_${k}_${n}`]=a=>a==='BTC'?[]:each(a,tf,(b,i)=>{const j=b.bi[i];if(j==null||j<w||i<w)return null;const B=Dt.BTC[tf];return b[i].c/b[i-w].c-B[j].c/B[j-w].c>x?{lim:b[i].c-k*b.atr[i],low:b[i].c-k*b.atr[i]-b.atr[i]}:null});
 for(const w of (tf===1?[72,168]:[42]))for(const x of [.08,.15])F[`lag${w}_${x}_${n}`]=a=>a==='BTC'?[]:each(a,tf,(b,i)=>{const j=b.bi[i];if(j==null||j<w||i<w)return null;const B=Dt.BTC[tf];return b[i].c/b[i-w].c-B[j].c/B[j-w].c<-x&&b[i].c>b[i-1].h?{low:ll(b,i,6)}:null});
 // trend up on this tf, pull to ema
 for(const e of ['e20','e50'])F[`pull_${e}_${n}`]=a=>each(a,tf,(b,i)=>b.e50[i]&&b.e20[i]>b.e50[i]&&b[i].c>b.e20[i]&&b.e50[i]>b.e50[i-6]?{lim:b[e][i],low:b[e][i]-b.atr[i]}:null);
 // BTC thrust: BTC up x over h bars -> buy coin now / on 1 atr dip
 for(const [h,x] of (tf===1?[[6,.03],[12,.04],[24,.05]]:[[3,.04],[6,.05],[12,.07]]))for(const k of [0,1,2])F[`thrust${h}_${x}_${k}_${n}`]=a=>each(a,tf,(b,i)=>{const j=b.bi[i];if(j==null||j<h)return null;const B=Dt.BTC[tf];return B[j].c/B[j-h].c-1>x?(k?{lim:b[i].c-k*b.atr[i],low:b[i].c-(k+1)*b.atr[i]}:{low:ll(b,i,12)}):null});
 F[`base_${n}`]=a=>each(a,tf,(b,i)=>i%(tf===1?24:6)===0?{low:ll(b,i,12)}:null);
}
// round 2 families: BTC-led turns and daily setups
const D1=Dt.BTC[24];
for(const w of [3,5,7,10])F['btcHi'+w+'d_1h']=a=>each(a,1,(b,i)=>{const j=b.bi[i];if(j==null||j<w*24+2)return null;const B=Dt.BTC[1];return B[j].c>hh(B,j-1,w*24)&&B[j-1].c<=hh(B,j-2,w*24)?{low:ll(b,i,24)}:null});
for(const w of [3,5,7])F['btcHi'+w+'dDip_1h']=a=>{let act=-1e9,ref=0;return each(a,1,(b,i)=>{const j=b.bi[i];if(j==null||j<w*24+2)return null;const B=Dt.BTC[1];if(B[j].c>hh(B,j-1,w*24)){act=i;ref=b[i].c}if(i-act>48||i===act)return null;return{lim:ref*0.97,low:ref*0.94}})};
for(const x of [.05,.08,.12])F['dayCrash'+x+'_24h']=a=>each24(a,(b,i)=>b[i].c/b[i-1].c-1<-x?{low:b[i].l}:null);
for(const w of [10,20,40])F['dayRecl'+w+'_24h']=a=>each24(a,(b,i)=>{const l=ll(b,i-1,w);return b[i].l<l&&b[i].c>l&&b[i].c>b[i].o?{low:b[i].l}:null});
F['dayEngulf_24h']=a=>each24(a,(b,i)=>b[i].c>b[i-1].h&&ll(b,i,3)<=ll(b,i,20)?{low:ll(b,i,3)}:null);
for(const w of [5,10,20])F['dayBo'+w+'_24h']=a=>each24(a,(b,i)=>b[i].c>hh(b,i-1,w)?{low:ll(b,i,3)}:null);
for(const n of [3,4,5])F['red'+n+'_24h']=a=>each24(a,(b,i)=>{for(let j=0;j<n;j++)if(b[i-j].c>=b[i-j].o)return null;return{low:b[i].l}});
for(const x of [1.8,2.5])for(const h of [0,1])F['volcap'+x+(h?'up':'')+'_4h']=a=>each(a,4,(b,i)=>b.vm[i-1]&&b[i-h].v>x*2*b.vm[i-1]&&b[i-h].c<b[i-h].o&&b[i-h].h-b[i-h].l>1.8*b.atr[i-1]&&(!h||b[i].c>b[i-1].c)?{low:ll(b,i,2)}:null);
for(const x of [.4,.6])F['wick'+x+'_4h']=a=>each(a,4,(b,i)=>{const r=b[i].h-b[i].l;return r>1.5*b.atr[i-1]&&(Math.min(b[i].o,b[i].c)-b[i].l)/r>x&&b[i].l<=ll(b,i,30)?{low:b[i].l}:null});
// stops x exits
const X=[];for(const [sn,sf] of [['5%',s=>e=>e*.95],['3%',s=>e=>e*.97],['2atr4',s=>e=>e-s.a4*2],['struct',s=>e=>Math.min(e*0.99,s.low-0.25*s.atr)]])for(const R of [1,2,3])for(const hold of [48,120,240])X.push({n:`${sn}|${R}R|${hold}h`,mk:s=>({i:s.i,lim:s.lim,stop:sf(s),R,hold,valid:s.tf===1?1:4})});
function a4(a,s){const b=Dt[a][4];const t=Dt[a].raw[s.i][0]+36e5;/* last closed 4h */let lo=0,hi=b.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(b[m].t+4*36e5<=t)lo=m;else hi=m-1}return b.atr[lo]}
module.exports={F,X,a4};
