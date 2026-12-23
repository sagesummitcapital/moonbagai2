const fs=require('fs');const C='BTC ETH SOL XRP BNB DOGE AVAX LINK SUI HYPE AAVE APT ARB BCH DOT ENA INJ LTC NEAR OP SEI TIA UNI ZEC'.split(' ');
const sl=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{for(const tf of ['4H','1H'])for(const a of C){const f=`data/${a}_${tf}.json`;if(fs.existsSync(f))continue;let after='',m=new Map(),bad=0;
 for(;;){let j;try{j=await (await fetch(`https://openapi.blofin.com/api/v1/market/candles?instId=${a}-USDT&bar=${tf}&limit=1440${after?'&after='+after:''}`)).json()}catch(e){j=null}
  if(!j||j.code!=='0'){if(++bad>8){console.log('fail',a,tf,JSON.stringify(j));break}await sl(3000);continue}bad=0;
  if(!j.data.length)break;const b=m.size;for(const k of j.data)if(k[8]==='1')m.set(+k[0],[+k[0],+k[1],+k[2],+k[3],+k[4],+k[7]]);
  const o=Math.min(...j.data.map(k=>+k[0]));if(m.size===b||String(o)===after)break;after=String(o);await sl(250)}
 const r=[...m.values()].sort((x,y)=>x[0]-y[0]);fs.writeFileSync(f,JSON.stringify(r));console.log(a,tf,r.length,r[0]&&new Date(r[0][0]).toISOString())}})()
