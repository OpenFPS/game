import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:8898},stdio:['ignore','pipe','inherit']})
let browser
try{
 const url='http://127.0.0.1:8898/'
 while(!String((await once(server.stdout,'data'))[0]).includes(url)){}
 browser=await chromium.launch({args:['--disable-background-timer-throttling']})
 async function join(index,mode='rtc'){
  const page=await browser.newPage()
  page.on('pageerror',console.error)
  page.on('console',m=>console.log(index,m.text()))
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<link rel=icon href=data:,>'}));await page.goto(url)
  await page.evaluate(async ({index,mode})=>{
   if(mode==='auto')window.RTCPeerConnection=class{constructor(){throw Error('RTC unavailable')}}
   const {connect}=await import('/network.js')
   const {geo}=await fetch('/map.json').then(r=>r.json())
   let requested=false,seq=0
   window.link=connect(geo,s=>{
    if(s.lobby&&!requested){
     requested=true;link.join({team:index%2,size:5,name:'User'+index,mode})
    }
    if(s.team!=null)window.slot=s.id
    if(s.players&&window.slot!=null){
     window.snap=s
     link.input({seq:++seq,round:s.round,f:1,yaw:0,weapon:1})
    }
   },console.log)
  },{index,mode})
  await page.waitForFunction(()=>window.snap?.acks[slot]>1,null,{timeout:11000})
  assert.ok((await page.evaluate(()=>link.info())).startsWith(mode==='rtc'?'WebRTC':'WebSocket'))
  return page
 }
 const pages=await Promise.all(Array.from({length:10},(_,j)=>join(j)))
 const p=pages[0]
 await p.waitForFunction(()=>snap.human.every(Boolean)&&snap.players.every(a=>a.weapon===1))
 const frame=await p.evaluate(()=>snap.frame)
 console.log('Ten WebRTC seats sending commands at frame',frame)
 const seat=await pages[3].evaluate(()=>slot)
 await pages[3].close()
 await p.waitForFunction(j=>!snap.human[j],seat)
 const sub=await join(3,'ws')
 assert.equal(await sub.evaluate(()=>slot),seat)
 assert.ok(await sub.evaluate(f=>snap.frame>f&&snap.round===1&&snap.human.every(Boolean),frame))
 console.log('Bot takeover and mixed WebSocket rejoin passed')
 await sub.close()
 await p.waitForFunction(j=>!snap.human[j],seat)
 const fallback=await join(3,'auto')
 assert.equal(await fallback.evaluate(()=>slot),seat)
 const denied=await fallback.evaluate(()=>new Promise(resolve=>{
  const ws=new WebSocket('ws://'+location.host)
  ws.onopen=()=>ws.send(JSON.stringify({code:'',geo:'other-build'}))
  ws.onclose=e=>resolve(e.code)
 }))
 assert.equal(denied,4001)
 console.log('Automatic fallback and map mismatch rejection passed')
}finally{await browser?.close();server.kill()}
