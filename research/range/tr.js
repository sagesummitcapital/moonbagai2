// range trades for one coin, every variant. fees: maker .02%, taker .06% + .05% slip; stop first when a bar hits both; funding from 2023
const fs=require('fs'),L=require('./lib');const a=process.argv[2],R=L.regime(),x=L.ctx(a),{b,f,atr}=x,HOLD=240;
const fu=fs.existsSync(`fund/${a}.json`)?JSON.parse(fs.readFileSync(`fund/${a}.json`)):[];const cum=[0];for(const q of fu)cum.push(cum[cum.length-1]+q[1]);
const fi=t=>{let l=0,h=fu.length;while(l<h){const m=(l+h)>>1;if(fu[m][0]<=t)l=m+1;else h=m}return cum[l]};
const ev=[];for(let i=130;i<x.n-1;i++){const r=R.get(Math.floor((f[i].t+4*L.H)/L.D)*L.D);if(!r)continue;const cl=x.clusters(i),q={};for(const d of L.DEFS){const g=x.range(d,i,cl);if(g)q[d]=[...g,...x.next(i,g[0],g[1],cl)]}ev[i]={k:r.tr+r.vo,q}}
const V={};const busy={};
// s side, j last known 1h index, lim limit price or null (taker at close), life in 1h bars
function trade(nm,s,i,lim,life,stop,tgt){if((busy[nm]||-1)>f[i].i)return;let j=f[i].i,e,fee;const c=f[i].c;
 if(lim==null){e=c*(1+s*5e-4);fee=6e-4}else{if(s*(c-lim)<=0)return;let k=j+1;for(;k<=j+life&&k<b.length;k++)if(s>0?b[k][3]<=lim*(1-5e-4):b[k][2]>=lim*(1+5e-4))break;if(k>j+life||k>=b.length)return;e=lim;fee=2e-4;j=k-1}
 const rk=s*(e-stop);if(!(rk/e>.004&&rk/e<.15)||s*(tgt-e)<.5*rk)return;
 let out,xf,k=j+1;const first=k;for(;k<b.length;k++){const B=b[k];if(s>0?B[3]<=stop:B[2]>=stop){out=stop*(1-s*5e-4);xf=6e-4;break}
  if((lim==null||k>first)&&(s>0?B[2]>=tgt*(1+5e-4):B[3]<=tgt*(1-5e-4))){out=tgt;xf=2e-4;break}if(k-first>=HOLD){out=B[4]*(1-s*5e-4);xf=6e-4;break}}
 if(k>=b.length)return;busy[nm]=k;const fd=s*(fi(b[k][0])-fi(b[first][0]));(V[nm]=V[nm]||[]).push([b[first][0],ev[i].k,+((s*(out-e)-e*(fee+xf+fd))/rk).toFixed(3),b[k][0]])}
for(let i=131;i<x.n-1;i++){if(!ev[i]||!ev[i-1])continue;const A=atr[i],c=f[i].c;for(const d of L.DEFS){const q=ev[i].q[d],p=ev[i-1].q[d];
 if(q){const[l,h]=q,mid=(l+h)/2;for(const s of [1,-1]){const E=s>0?l:h,O=s>0?h:l;for(const m of [.5,1,1.5,2]){const S=E-s*m*A;trade(`F|${d}|${s}|${m}|mid`,s,i,E,4,S,mid);trade(`F|${d}|${s}|${m}|opp`,s,i,E,4,S,O);trade(`F|${d}|${s}|${m}|2R`,s,i,E,4,S,E+s*2*m*A)}}}
 if(p){const[l,h,dn,up]=p;for(const s of [1,-1]){const lv=s>0?h:l,nx=s>0?up:dn;if(s*(c-lv)>.1*A&&s*(f[i-1].c-lv)<=0)for(const m of [.5,1,1.5]){const S=lv-s*m*A;
   for(const[T,g]of [['next',nx],['2R',0],['3R',0]]){const n=T==='next'?0:+T[0];if(T==='next'&&nx==null)continue;trade(`B|${d}|${s}|${m}|${T}`,s,i,null,0,S,n?c+s*n*Math.abs(c-S):g);for(const w of [24,48])trade(`R|${d}|${s}|${m}|${T}|${w}`,s,i,lv,w,S,n?lv+s*n*m*A:g)}}
   // failed break: poked 0.25 ATR beyond the far edge within 3 bars, closed back inside -> trade back in
   const E=s>0?l:h;const z=ev[i-3]&&ev[i-3].q[d];if(z){const ed=s>0?z[0]:z[1];let ex=s>0?1e99:-1;for(let j=i-2;j<=i;j++)ex=s>0?Math.min(ex,f[j].l):Math.max(ex,f[j].h);
    if(s*(ed-ex)>.25*A&&s*(c-ed)>0&&s*(f[i-1].c-ed)<=0)for(const m of [.1,.5]){const S=ex-s*m*A,O=s>0?z[1]:z[0];trade(`V|${d}|${s}|${m}|mid`,s,i,null,0,S,(z[0]+z[1])/2);trade(`V|${d}|${s}|${m}|opp`,s,i,null,0,S,O);trade(`V|${d}|${s}|${m}|2R`,s,i,null,0,S,c+s*2*Math.abs(c-S))}}}}}}
fs.writeFileSync(`out/tr_${a}.json`,JSON.stringify(V));
