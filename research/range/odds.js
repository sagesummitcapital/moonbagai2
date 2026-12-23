const fs=require('fs');const O=[],B=[];for(const f of fs.readdirSync('out').filter(f=>f.startsWith('ev_'))){const a=f.slice(3,-5),j=JSON.parse(fs.readFileSync('out/'+f));for(const o of j.O){o.a=a;O.push(o)}for(const o of j.B){o.a=a;B.push(o)}}
const wk=t=>Math.floor(t/6048e5),Y=t=>new Date(t).getUTCFullYear();
// mean of v with week-clustered t
const st=v=>{const g=new Map();let s=0;for(const[t,x]of v){s+=x;const k=wk(t);g.set(k,(g.get(k)||0)+x)}const n=v.length,m=s/n;const c=new Map();for(const[t]of v)c.set(wk(t),(c.get(wk(t))||0)+1);let q=0;for(const[k,x]of g)q+=(x-m*c.get(k))**2;return{n,m,t:m/Math.sqrt(q)*n,w:g.size}};
const pc=x=>(100*x).toFixed(1).padStart(5);
const row=(nm,v,y,p,c)=>{v=v.filter(o=>o[y]!=null);if(v.length<30)return;const act=v.reduce((s,o)=>s+o[y],0)/v.length,ex=v.reduce((s,o)=>s+o[p],0)/v.length,d=st(v.map(o=>[o.t,o[y]-o[p]]));let e='';if(c){const u=v.filter(o=>o.ctl!=null);const z=st(u.map(o=>[o.t,o[y]-o.ctl]));e=` | vs same-market random spot ${pc(z.m)} t ${z.t.toFixed(1)}`}console.log(nm.padEnd(34),`n ${String(v.length).padStart(6)} wks ${d.w} actual ${pc(act)} chance ${pc(ex)} diff ${pc(d.m)} t ${d.t.toFixed(1)}${e}`)};
const bk=p=>p<.2?'0-20':p<.4?'20-40':p<.6?'40-60':p<.8?'60-80':'80-100';const K=['downhigh','downlow','chophigh','choplow','uphigh','uplow'];
module.exports={O,B,st,wk,Y};
if(require.main===module){
for(const u of ['BTC','ALL'])for(const def of ['d5','formed','sr']){const S=O.filter(o=>o.def===def&&(u==='ALL'||o.a==='BTC'));console.log(`\n=== TOP FIRST ${u} ${def} unresolved ${(100*S.filter(o=>o.y==null).length/S.length).toFixed(1)}%`);
 row('all',S,'y','p',1);for(const q of ['0-20','20-40','40-60','60-80','80-100'])row('pos '+q,S.filter(o=>bk(o.p)===q),'y','p',1);for(const k of K)row(k,S.filter(o=>o.key===k),'y','p',1);for(const q of ['0-20','20-40','40-60','60-80','80-100'])row('downhigh pos '+q,S.filter(o=>o.key==='downhigh'&&bk(o.p)===q),'y','p',1)}
for(const u of ['BTC','ALL'])for(const def of ['d5','formed','sr'])for(const s of [1,-1]){const S=B.filter(o=>o.def===def&&o.s===s&&(u==='ALL'||o.a==='BTC'));console.log(`\n=== BREAK ${s>0?'UP':'DOWN'} ${u} ${def}`);
 row('next level before mid-range',S,'yMid','pMid');row('next level before retest',S,'yRet','pRet');for(const k of K)row(k+' next bef mid',S.filter(o=>o.key===k),'yMid','pMid');row('downhigh next bef retest',S.filter(o=>o.key==='downhigh'),'yRet','pRet');row('strong body>1.5 next bef mid',S.filter(o=>o.body>1.5),'yMid','pMid')}}
