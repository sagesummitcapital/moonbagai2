// append the newest closed 1h bars from BloFin to data/
const fs=require('fs');const C=fs.readdirSync(__dirname+'/data').map(f=>f.split('_')[0]);
(async()=>{for(const a of C){const f=`${__dirname}/data/${a}_1H.json`,r=JSON.parse(fs.readFileSync(f)),m=new Map(r.map(k=>[k[0],k]));
 const j=await (await fetch(`https://openapi.blofin.com/api/v1/market/candles?instId=${a}-USDT&bar=1H&limit=200`)).json();
 if(j.code!=='0'){console.log('fail',a,JSON.stringify(j));continue}
 for(const k of j.data)if(k[8]==='1')m.set(+k[0],[+k[0],+k[1],+k[2],+k[3],+k[4],+k[7]]);
 const o=[...m.values()].sort((x,y)=>x[0]-y[0]);fs.writeFileSync(f,JSON.stringify(o));const z=o[o.length-1];console.log(a,o.length-r.length,new Date(z[0]).toISOString(),z[4]);await new Promise(r=>setTimeout(r,250))}})()
