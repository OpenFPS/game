// A real match host with ten players on it, who all run around and shoot.
import {fork} from 'node:child_process'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import WebSocket from 'ws'
import {gunzipSync} from 'node:zlib'
import {at} from './numbers.mjs'
const runtime=fileURLToPath(new URL('../runtime/',import.meta.url)),origin='https://bench.test'
const {geo}=JSON.parse(readFileSync(runtime+'public/map.json'))
const wait=ms=>new Promise(r=>setTimeout(r,ms))
// With more than one room, ten players sit in each.
export default async({seconds=20,rooms=1}={})=>{
 const players=10*rooms
 const probe=createServer().listen(0,'127.0.0.1');await once(probe,'listening')
 const {port}=probe.address();probe.close();await once(probe,'close')
 const child=fork('server.mjs',[],{cwd:runtime,env:{...process.env,PORT:port,LIVE_MODE:'classic',LIVE_ORIGIN:origin},execArgv:['--import',new URL('probe.mjs',import.meta.url).href,...rooms>1?['--import',new URL('rooms.mjs',import.meta.url).href]:[]],silent:true})
 const seats=[]
 try{
  let log='';child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d)
  for(let k=0;!log.includes('http://');k++){if(k>200)throw Error('No server: '+log);await wait(50)}
  let bytes=0,updates=0,counting=false
  let room=''
  for(let id=0;id<players;id++){
   const fresh=id>=10&&id%10===0
   const s=new WebSocket(`ws://127.0.0.1:${port}/v1/play/classic${fresh?'?session=new':room}`,{origin});await once(s,'open')
   const seat={s,seq:0,round:1};seats.push(seat)
   s.on('message',(data,binary)=>{
    if(counting&&binary){bytes+=data.length;updates++}
    if(binary){
     // Newer hosts number their updates, and want to hear which arrived.
     const n=/^\{"n":(\d+)/.exec(gunzipSync(data))
     if(n)seat.got=Number(n[1])
    }
    if(!binary){const m=JSON.parse(data);if(m.team!=null)seat.in=true;if(m.lobby&&!seat.asked){seat.asked=true;if(fresh)room='?session='+m.session.id;s.send('{"direct":true}')}if(m.direct)s.send(JSON.stringify({team:id%2,size:5,name:'P'+id,pack:true,delta:true}))}
   })
   s.send(JSON.stringify({geo,...fresh&&{roomName:'Bench '+id}}))
   for(let k=0;!seat.in;k++){if(k>200)throw Error('No seat '+id);await wait(20)}
  }
  let k=0
  const move=setInterval(()=>{
   k++
   for(const [id,p] of seats.entries())p.s.send(JSON.stringify({seq:++p.seq,round:1,yaw:id+k*.01,pitch:0,f:k%200<150?1:-1,r:k%50<25?1:-1,jump:k%90===0,weapon:1,fire:(k+id*7)%60<4,seenFrame:k,got:p.got}))
  },1000/60)
  // Skip the buying time.
  await wait(4000);counting=true;child.send('start')
  await wait(seconds*1000);counting=false;child.send('stop')
  const {bench:r}=await new Promise(ok=>child.on('message',m=>m.bench&&ok(m)))
  clearInterval(move)
  return {'host: one core (%)':r.cpu,'host: tick median (ms)':at(r.took,.5),'host: tick 99th (ms)':at(r.took,.99),
   'host: ticks over 4 ms late (%)':100*r.late.filter(x=>x>4).length/r.late.length,'host: garbage collection (%)':r.gc,
   'host: memory (MB)':r.rss,'host: update (kB)':bytes/updates/1000,'host: per player (kB/s)':bytes/players/seconds/1000,'host: updates (per s)':updates/players/seconds}
 }finally{for(const p of seats)p.s.terminate();child.kill()}
}
