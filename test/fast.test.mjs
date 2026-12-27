// Public matches move commands and snapshots to a data channel, and must do without it at any time.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import {fork,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {existsSync,readFileSync} from 'node:fs'
import WebSocket from 'ws'
const library=new URL('../runtime/node_modules/@roamhq/wrtc/lib/index.js',import.meta.url)
const skip=!existsSync(library)&&!process.env.CI&&'Run npm ci --prefix runtime for the WebRTC paths'
const origin='http://127.0.0.1:8091',{geo}=JSON.parse(readFileSync('runtime/public/map.json'))
const pause=ms=>new Promise(r=>setTimeout(r,ms))
async function until(check,what,ms=9000){
 for(const end=performance.now()+ms;performance.now()<end;await pause(20))if(check())return
 assert.fail('Timed out: '+(typeof what==='function'?what():what))
}
async function host(t,ice){
 const probe=net.createServer().listen(0,'127.0.0.1');await once(probe,'listening')
 const {port}=probe.address();probe.close();await once(probe,'close')
 const child=fork('server.mjs',[],{cwd:'runtime',env:{...process.env,PORT:port,LIVE_MODE:'classic',LIVE_ORIGIN:origin},silent:true})
 t.after(()=>child.kill())
 let log='';child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d)
 if(ice)child.send({ice})
 await until(()=>log.includes('http://'),'server start '+log)
 return {child,log:()=>log,url:'ws://127.0.0.1:'+port+'/v1/play/classic'}
}
let peers=[],leaving=[]
async function player(t,url,id=0){
 const {default:wrtc}=await import(library)
 globalThis.RTCPeerConnection=class extends wrtc.RTCPeerConnection{
  constructor(){super({iceServers:[]});peers.push(this)}
  createDataChannel(...a){return this.channel=super.createDataChannel(...a)}
 }
 globalThis.WebSocket=class extends WebSocket{constructor(u){super(u,{origin});this.on('error',()=>{})}}
 globalThis.addEventListener=(_,fn)=>leaving.push(fn)
 const {connect}=await import('../runtime/public/network.js')
 const c={seq:0,seats:[],frames:0}
 c.link=connect(geo,s=>{
  if(s.lobby){c.fast=s.fast;if(!c.asked){c.asked=true;c.link.join({team:id%2,name:'P'+id,size:1})}}
  if(s.team!=null)c.seats.push(s.id)
  if(s.players){c.frames++;c.last=s}
 },(text,closed)=>{c.notice=text;c.closed=closed},url)
 const walk=setInterval(()=>{if(c.last)c.link.input({seq:++c.seq,round:c.last.round,f:1,r:0,yaw:0,pitch:0,weapon:1})},16)
 t.after(()=>{clearInterval(walk);for(const f of leaving.splice(0))f();for(const p of peers.splice(0))p.close()})
 c.kind=()=>c.link.info().split(' ')[0]
 c.playing=async what=>{const {frames,seq}=c;await until(()=>c.frames>frames+30&&c.last.acks[id]>seq,()=>what+' '+JSON.stringify({id,info:c.link.info(),frames:c.frames-frames,seq,acks:c.last?.acks,frame:c.last?.frame,notice:c.notice,closed:c.closed}))}
 return c
}
test('a seated player moves to the data channel, and back when it falls silent either way',{skip,timeout:60000},async t=>{
 const {child,log,url}=await host(t,{iceServers:[]})
 for(const [id,mute] of [ch=>{ch.send=()=>{}},ch=>{ch.onmessage=()=>{}},ch=>ch.close()].entries()){
  const c=await player(t,url,id%2)
  await until(()=>c.kind()==='WebRTC','the data channel')
  await c.playing('playing on it')
  const seen=c.frames
  mute(peers.at(-1).channel)
  await until(()=>c.kind()==='WebSocket','coming back')
  await c.playing('playing on the WebSocket').catch(e=>{e.message+=' server '+child.exitCode+' '+child.signalCode+' '+log().slice(-1500);throw e})
  assert(c.frames>seen);assert.equal(c.seats.length,1);assert(!c.closed,c.notice)
  for(const f of leaving.splice(0))f()
  await pause(200)
 }
 assert.equal(child.exitCode,null)
})
test('the host passes on a crosshair, and only a real one',{skip,timeout:30000},async t=>{
 const {url}=await host(t),c=await player(t,url),{defaults,packLook}=await import('../runtime/public/look.js')
 await c.playing('playing')
 const look=packLook({...defaults,shape:'chevron',scope:'ring'}),mine=()=>c.last.players[c.seats[0]].look
 c.link.command({look});await until(()=>mine()===look,'the crosshair')
 for(const bad of [look+'.1','x',7,{}])c.link.command({look:bad})
 await c.playing('playing on');assert.equal(mine(),look)
})
test('a crash in the WebRTC library costs a moment on the WebSocket, not the match',{skip,timeout:60000},async t=>{
 const {child,log,url}=await host(t,{iceServers:[]}),c=await player(t,url)
 await until(()=>c.kind()==='WebRTC','the data channel');await c.playing('playing on it')
 const {frame,round}=c.last,seat=c.seats.length
 process.kill(Number(execFileSync('pgrep',['-P',String(child.pid)]).toString().trim()),'SIGSEGV')
 await until(()=>c.kind()==='WebSocket','coming back');await c.playing('playing on the WebSocket')
 assert(c.last.frame>frame);assert.equal(c.last.round,round);assert.equal(c.seats.length,seat);assert.match(log(),/WebRTC stopped/)
 await until(()=>c.kind()==='WebRTC','a new data channel');await c.playing('playing on that')
 assert.equal(child.exitCode,null);assert.equal(child.signalCode,null)
})
test('without a way to reach it the match stays on the WebSocket',{skip,timeout:30000},async t=>{
 const {url}=await host(t),c=await player(t,url),before=peers.length
 await c.playing('playing');await pause(500)
 assert.equal(c.fast,undefined);assert.equal(c.kind(),'WebSocket');assert.equal(peers.length,before)
})
test('bad offers do not disturb anybody',{skip,timeout:30000},async t=>{
 const {child,url}=await host(t,{iceServers:[]}),c=await player(t,url)
 await until(()=>c.kind()==='WebRTC','the data channel')
 const s=new WebSocket(url,{origin}),got=[];s.on('message',m=>{try{got.push(JSON.parse(m))}catch{}});await once(s,'open')
 const say=o=>s.send(JSON.stringify(o))
 say({geo});await until(()=>got.some(m=>m.lobby),'the lobby')
 say({direct:true});await until(()=>got.some(m=>m.direct),'the socket')
 const offer={type:'offer',sdp:'v=0\r\n'}
 say({offer})
 say({team:1,size:1,name:'Bad'});await until(()=>got.some(m=>m.team===1),'a seat')
 for(const bad of [offer,{type:'offer',sdp:'x'.repeat(9000)},{type:'answer',sdp:''},null,{},7,offer,offer,offer])say({offer:bad})
 s.send('{"offer":');say({slow:true});say({slow:true})
 await pause(500)
 assert(!got.some(m=>m.answer));assert.equal(s.readyState,1)
 await c.playing('the other player');assert.equal(c.kind(),'WebRTC')
 s.close();assert.equal(child.exitCode,null)
})
