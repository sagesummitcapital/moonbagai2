const fs=require('fs');const H=36e5,D=864e5;
exports.COINS=(process.env.DD==='old'?'BTC ETH LTC BCH LINK ZEC UNI AAVE SOL DOGE DOT AVAX NEAR':'BTC ETH SOL XRP BNB DOGE AVAX LINK SUI HYPE AAVE APT ARB BCH DOT ENA INJ LTC NEAR OP SEI TIA UNI ZEC').split(' ');
const load=(a,t='1H')=>{const r=JSON.parse(fs.readFileSync(`${__dirname}/${process.env.DD||'data'}/${a}_${t}.json`));// fill gaps flat
 const o=[];for(const k of r){while(o.length&&k[0]-o[o.length-1][0]>(t==='1H'?H:4*H)){const p=o[o.length-1];o.push([p[0]+(t==='1H'?H:4*H),p[4],p[4],p[4],p[4],0])}o.push(k)}return o};
exports.load=load;
exports.agg=(b,hrs)=>{const o=[];const s=hrs*H;for(let i=0;i<b.length;i++){const q=Math.floor(b[i][0]/s)*s;let x=o[o.length-1];if(!x||x.t!==q)o.push(x={t:q,o:b[i][1],h:b[i][2],l:b[i][3],c:b[i][4],v:b[i][5],i,n:1});else{x.h=Math.max(x.h,b[i][2]);x.l=Math.min(x.l,b[i][3]);x.c=b[i][4];x.v+=b[i][5];x.i=i;x.n++}}
 if(o.length&&o[o.length-1].n<hrs)o.pop();return o}; // .i = last 1h index of bar
exports.regime=()=>{const d=exports.agg(load('BTC'),24);const n=d.length,rv=[],R=new Map();
 for(let i=0;i<n;i++){const lr=[];for(let j=Math.max(1,i-19);j<=i;j++)lr.push(Math.log(d[j].c/d[j-1].c));const m=lr.reduce((a,b)=>a+b,0)/lr.length;rv[i]=lr.length<20?null:Math.sqrt(lr.reduce((a,b)=>a+(b-m)**2,0)/(lr.length-1)*365);
  const av=k=>{let s=0;for(let j=i-k+1;j<=i;j++)s+=d[j].c;return s/k};let tr=null,vo=null;
  if(i>=49){const s20=av(20),s50=av(50);tr=d[i].c>s50&&s20>s50?'up':d[i].c<s50&&s20<s50?'down':'chop';const h=rv.slice(Math.max(0,i-365),i).filter(x=>x!=null).sort((a,b)=>a-b);if(h.length)vo=rv[i]>(h.length%2?h[(h.length-1)/2]:(h[h.length/2-1]+h[h.length/2])/2)?'high':'low'}
  R.set(d[i].t+D,{tr,vo,r30:i>=30?d[i].c/d[i-30].c-1:null,c:d[i].c})}return R}; // key = day on which it is known
