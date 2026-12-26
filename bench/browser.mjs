// Loading, frame time, memory and the time from a click to your own gunshot, in a real browser on
// the built site: npm run build first. Frames are drawn as fast as they can be, not at the screen's rate. BENCH_GPU picks how Chromium draws (gl-egl, metal, ...).
import {createServer} from 'node:http'
import {createReadStream,existsSync,statSync,readFileSync} from 'node:fs'
import {once} from 'node:events'
import {chromium} from 'playwright-core'
import {at} from './numbers.mjs'
const types={html:'text/html',js:'text/javascript',json:'application/json',css:'text/css',wasm:'application/wasm',jpg:'image/jpeg',png:'image/png'}
const gpu=process.env.BENCH_GPU??(process.platform==='darwin'?'metal':process.platform==='linux'?'gl-egl':'default')
export default async({seconds=15}={})=>{
 const root=readFileSync('dist/current','utf8').trim();let bytes=0
 const server=createServer((q,r)=>{
  let path=root+decodeURIComponent(new URL(q.url,'http://x').pathname);if(path.endsWith('/'))path+='index.html'
  if(path.includes('..')||!existsSync(path)||!statSync(path).isFile()){r.writeHead(404);return r.end()}
  bytes+=statSync(path).size
  r.writeHead(200,{'Content-Type':types[path.split('.').pop()]??'application/octet-stream','Cache-Control':'max-age=600'});createReadStream(path).pipe(r)
 }).listen(0,'127.0.0.1');await once(server,'listening')
 const b=await chromium.launch({args:['--use-angle='+gpu,'--enable-gpu','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-frame-rate-limit','--disable-gpu-vsync','--autoplay-policy=no-user-gesture-required']})
 try{
  const p=await b.newPage({viewport:{width:900,height:560}}),errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
   const start=AudioBufferSourceNode.prototype.start
   window.sounds=[];AudioBufferSourceNode.prototype.start=function(...a){sounds.push([performance.now(),this.buffer?.duration]);return start.apply(this,a)}
  })
  const url='http://127.0.0.1:'+server.address().port+'/dust2/',out={}
  for(const visit of ['first','second']){
   bytes=0;const t=performance.now()
   await p.goto(url);await p.waitForSelector('#teamChoices button:not([disabled])',{timeout:60000})
   out[`browser: ${visit} visit until the lobby (s)`]=(performance.now()-t)/1000
   if(visit==='first')out['browser: downloaded for the lobby (MB)']=bytes/1e6
  }
  const t=performance.now()
  await p.click('#teamChoices button >> nth=0');await p.waitForSelector('#hud:not([hidden])',{timeout:60000})
  out['browser: lobby until in the match (s)']=(performance.now()-t)/1000
  // Until the buying time is over and everything nearby has been drawn once.
  await p.waitForTimeout(5000)
  const cdp=await p.context().newCDPSession(p);await cdp.send('Performance.enable')
  const heap=async()=>(await cdp.send('Performance.getMetrics')).metrics.find(m=>m.name==='JSHeapUsedSize').value/1048576
  await cdp.send('HeapProfiler.collectGarbage')
  const before=await heap()
  await p.keyboard.down('w')
  const frames=await p.evaluate(ms=>new Promise(ok=>{
   const list=[],began=performance.now();let last=began
   requestAnimationFrame(function next(){const t=performance.now();list.push(t-last);last=t;t-began<ms?requestAnimationFrame(next):ok(list.slice(5))})
  }),seconds*1000)
  await p.keyboard.up('w')
  out['browser: frame median (ms)']=at(frames,.5);out['browser: frame 99th (ms)']=at(frames,.99);out['browser: frames over 33 ms (%)']=100*frames.filter(x=>x>33).length/frames.length
  const after=await heap()
  await cdp.send('HeapProfiler.collectGarbage');const kept=await heap()
  out['browser: script memory in use (MB)']=kept;out['browser: garbage (MB/s)']=Math.max(0,after-before)/seconds
  const delays=await p.evaluate(async()=>{
   const list=[],pause=ms=>new Promise(r=>setTimeout(r,ms))
   for(let k=0;k<12;k++){
    await pause(400);const n=sounds.length,t=performance.now()
    const at={button:0,bubbles:true,clientX:450,clientY:280}
    const to=document.pointerLockElement??document.querySelector('canvas')
    to.dispatchEvent(new MouseEvent('mousedown',at));await pause(120);to.dispatchEvent(new MouseEvent('mouseup',at))
    const heard=sounds.slice(n).find(s=>s[0]>=t);if(heard)list.push(heard[0]-t)
   }
   return list
  })
  if(delays.length>5)out['browser: click to own gunshot (ms)']=at(delays,.5)
  if(errors.length)throw Error(errors[0])
  return out
 }finally{await b.close();server.close()}
}
