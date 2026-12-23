// one coin -> first-touch events. Usage: node ev.js COIN
const fs=require('fs'),L=require('./lib');const a=process.argv[2],R=L.regime(),x=L.ctx(a),{b,f,atr}=x,CAP=720;
let sd=0;for(const c of a)sd=sd*31+c.charCodeAt(0);const rnd=()=>{sd=(sd*1103515245+12345)%2147483648;return sd/2147483648};
// 1 = up first, 0 = down first, null = both in one bar or unresolved in 30 days
const race=(j,up,dn)=>{for(let k=j+1;k<=j+CAP&&k<b.length;k++){const u=b[k][2]>=up,d=b[k][3]<=dn;if(u&&d)return null;if(u)return 1;if(d)return 0}return null};
const rg=i=>R.get(Math.floor((f[i].t+4*L.H)/L.D)*L.D);
const by={};for(let i=130;i<x.n;i++){const r=rg(i);if(r)(by[r.tr+r.vo]=by[r.tr+r.vo]||[]).push(i)}
const O=[],B=[];
for(let i=130;i<x.n-1;i++){const r=rg(i);if(!r)continue;const cl=x.clusters(i),A=atr[i],c=f[i].c,key=r.tr+r.vo;
 for(const def of L.DEFS){const q=x.range(def,i,cl);if(!q)continue;const[l,h]=q,p=(c-l)/(h-l);
  if(i%6===(a.length+a.charCodeAt(0))%6&&p>.02&&p<.98){let lt=0;for(let j=i;j>i-60;j--){const u=f[j].h>=h-.25*A,d=f[j].l<=l+.25*A;if(u!==d){lt=u?1:-1;break}}
   let ctl=[];const pool=by[key];for(let k=0;k<4;k++){const z=pool[Math.floor(rnd()*pool.length)],w=race(f[z].i,f[z].c*(1+(h-c)/c),f[z].c*(1-(c-l)/c));if(w!=null)ctl.push(w)}
   O.push({def,t:f[i].t,key,r30:r.r30,p,y:race(f[i].i,h,l),ctl:ctl.length?ctl.reduce((m,n)=>m+n)/ctl.length:null,m6:(c-f[i-6].c)/A,m30:(c-f[i-30].c)/A,m1:(c-f[i].o)/A,lt,w:(h-l)/A})}
  // break: this bar closes beyond the range known one bar earlier
 }
 const cp=x.clusters(i-1);for(const def of L.DEFS){const q=x.range(def,i-1,cp);if(!q)continue;const[l,h]=q,A1=atr[i-1];const s=c>h+.1*A1?1:c<l-.1*A1?-1:0;if(!s)continue;
  const nx=x.next(i-1,l,h,cp)[s>0?1:0];if(nx==null)continue;const lv=s>0?h:l,mid=(l+h)/2,dn=s*(nx-c);if(dn<.1*A1)continue;const j=f[i].i;
  const v=(t1,t2)=>{const w=s>0?race(j,t1,t2):race(j,t2,t1);return w==null?null:s>0?w:1-w};
  B.push({def,t:f[i].t,key,r30:r.r30,s,dn:dn/A1,yMid:v(nx,mid),pMid:s*(c-mid)/(s*(c-mid)+dn),yRet:v(nx,lv),pRet:s*(c-lv)/(s*(c-lv)+dn),body:s*(f[i].c-f[i].o)/A1})}}
fs.writeFileSync(`${__dirname}/out/ev_${a}.json`,JSON.stringify({O,B}));
