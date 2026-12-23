// can anything known at the time beat the distance odds? logistic with offset logit(chance), fit to 2024, scored on 2025 and 2026
const{O,B,st,Y}=require('./odds');const lg=p=>Math.log(p/(1-p)),sg=z=>1/(1+Math.exp(-z)),cl=x=>Math.max(-3,Math.min(3,x));
const dir=k=>k.startsWith('up')?1:k.startsWith('down')?-1:0,vol=k=>k.endsWith('high')?1:-1;
const FO=o=>[1,dir(o.key),vol(o.key),cl(o.r30*5),cl(o.m1/2),cl(o.m6/3),cl(o.m30/6),o.lt,(o.p-.5)*2,(o.p-.5)*2*vol(o.key),dir(o.key)*cl(o.m6/3),cl((o.w-8)/6)];
const FB=o=>[1,o.s*dir(o.key),vol(o.key),o.s*cl(o.r30*5),cl(o.body/2),o.s,cl(o.dn/3),cl(o.body/2)*o.s*dir(o.key)];
function fit(X,y,off){const k=X[0].length,w=Array(k).fill(0);for(let it=0;it<25;it++){const G=Array(k).fill(0),Hh=X[0].map((_,i)=>X[0].map((_,j)=>i===j?20:0));for(let i=0;i<k;i++)G[i]=-20*w[i];
  for(let n=0;n<X.length;n++){let z=off[n];for(let i=0;i<k;i++)z+=w[i]*X[n][i];const p=sg(z),v=p*(1-p);for(let i=0;i<k;i++){G[i]+=X[n][i]*(y[n]-p);for(let j=0;j<k;j++)Hh[i][j]+=v*X[n][i]*X[n][j]}}
  const M=Hh.map((r,i)=>[...r,G[i]]);for(let c=0;c<k;c++){let p=c;for(let r=c;r<k;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];for(let r=0;r<k;r++)if(r!==c){const f=M[r][c]/M[c][c];for(let q=c;q<=k;q++)M[r][q]-=f*M[c][q]}}
  let mx=0;for(let i=0;i<k;i++){const d=M[i][k]/M[i][i];w[i]+=d;mx=Math.max(mx,Math.abs(d))}if(mx<1e-6)break}return w}
const go=(nm,S,F,y,p)=>{S=S.filter(o=>o[y]!=null&&o[p]>.01&&o[p]<.99);const tr=S.filter(o=>Y(o.t)<=2024);if(tr.length<200)return;const w=fit(tr.map(F),tr.map(o=>o[y]),tr.map(o=>lg(o[p])));
 for(const yr of [2025,2026]){const te=S.filter(o=>Y(o.t)===yr);if(te.length<30)continue;const pr=te.map(o=>sg(lg(o[p])+F(o).reduce((s,x,i)=>s+x*w[i],0)));
  const ll=(q,a)=>-(a?Math.log(q):Math.log(1-q)),d=st(te.map((o,i)=>[o.t,ll(o[p],o[y])-ll(pr[i],o[y])]));const base=te.reduce((s,o)=>s+ll(o[p],o[y]),0)/te.length;
  // when the model leans 5+ points away from the distance odds, is it right?
  const ln=te.map((o,i)=>[o.t,Math.sign(pr[i]-o[p])*(o[y]-o[p]),Math.abs(pr[i]-o[p])]).filter(q=>q[2]>.05),q=ln.length>20?st(ln):null;
  const hit=te.filter((o,i)=>(pr[i]>.5)===(o[y]===1)).length/te.length,hb=te.filter(o=>(o[p]>.5)===(o[y]===1)).length/te.length;
  console.log(nm.padEnd(20),yr,'n',String(te.length).padStart(5),'logloss gain %',(100*d.m/base).toFixed(2).padStart(6),'t',d.t.toFixed(1).padStart(4),'| right side: model',(100*hit).toFixed(1),'distance only',(100*hb).toFixed(1),q?`| leans 5+pts n ${q.n} edge ${(100*q.m).toFixed(1)} pts t ${q.t.toFixed(1)}`:'')}};
for(const u of ['BTC','ALL'])for(const def of ['d5','formed','sr']){const f=o=>o.def===def&&(u==='ALL'||o.a==='BTC');go(`top-first ${u} ${def}`,O.filter(f),FO,'y','p');go(`break-mid ${u} ${def}`,B.filter(f),FB,'yMid','pMid');go(`break-retest ${u} ${def}`,B.filter(f),FB,'yRet','pRet')}
