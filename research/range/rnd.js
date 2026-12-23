// random entries, same exit as the retest short/long (1.5 ATR stop, 3R, 240h), taker in, by market type; node rnd.js
const L=require('./lib');const R=L.regime(),o={};let sd=7;const rnd=()=>{sd=(sd*1103515245+12345)%2147483648;return sd/2147483648};
for(const a of L.COINS){const x=L.ctx(a),{b,f,atr}=x;for(let n=0;n<1500;n++){const i=130+Math.floor(rnd()*(x.n-200)),r=R.get(Math.floor((f[i].t+4*L.H)/L.D)*L.D);if(!r)continue;const yr=f[i].t>=Date.parse('2026-01-01')?'2026':'pre';
 for(const s of[1,-1]){const e=f[i].c,rk=1.5*atr[i];if(rk/e<.004||rk/e>.15)continue;let k=f[i].i+1,z=k+240,res=null;for(;k<b.length&&k<=z;k++){if(s>0?b[k][3]<=e-rk:b[k][2]>=e+rk){res=-1-e*.0013/rk;break}if(s>0?b[k][2]>=e+3*rk:b[k][3]<=e-3*rk){res=3-e*.0004/rk;break}}if(res==null){if(k>=b.length)continue;res=s*(b[k-1][4]-e)/rk-e*.0013/rk}
  for(const key of[r.tr+r.vo,'all']){const q=`${s>0?'long':'short'} ${key} ${yr}`;(o[q]=o[q]||[0,0]);o[q][0]+=res;o[q][1]++}}}}
for(const q of Object.keys(o).sort())console.log(q.padEnd(24),(o[q][0]/o[q][1]).toFixed(3),o[q][1]);
