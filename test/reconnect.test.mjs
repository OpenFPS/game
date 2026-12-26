import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import WebSocket from 'ws'
const origin='http://127.0.0.1:8091',{geo}=JSON.parse(readFileSync('runtime/public/map.json'))
const free=async()=>{const s=net.createServer().listen(0,'127.0.0.1');await once(s,'listening');const {port}=s.address();s.close();await once(s,'close');return port}
async function until(check,what,ms=9000){
 for(const end=performance.now()+ms;performance.now()<end;await new Promise(r=>setTimeout(r,20)))if(check())return
 assert.fail('Timed out: '+what)
}
// A wire that delays everything, unevenly, and can be cut or go dead.
async function wire(target,delay=0,jitter=0){
 const pairs=new Set(),state={dead:false,links:0,cut(){for(const p of pairs)for(const s of p)s.resetAndDestroy()}}
 const server=net.createServer(a=>{
  if(state.refuse)return a.destroy()
  state.links++
  const b=net.connect(target,'127.0.0.1'),pair=[a,b],dead=()=>state.dead&&born<state.dead,born=performance.now();pairs.add(pair)
  for(const [from,to] of [[a,b],[b,a]]){
   let due=0
   from.on('data',d=>{if(dead())return;due=Math.max(due,performance.now()+delay+Math.random()*jitter);setTimeout(()=>to.destroyed||to.write(d),due-performance.now())})
   from.on('error',()=>{});from.on('close',()=>{pairs.delete(pair);if(!dead())setTimeout(()=>to.destroy(),delay+jitter+5)})
  }
 }).listen(0,'127.0.0.1')
 await once(server,'listening')
 state.port=server.address().port;state.close=()=>{state.cut();server.close()}
 return state
}
test('a player keeps the seat through lag, cut and dead connections, also in a private room',{timeout:50000},async t=>{
 const port=await free()
 const child=fork('server.mjs',[],{cwd:'runtime',env:{...process.env,PORT:port,LIVE_MODE:'classic',LIVE_ORIGIN:origin},silent:true})
 t.after(()=>child.kill())
 let log='';child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d)
 await until(()=>log.includes('http://'),'server start '+log)
 const line=await wire(port,60,50);t.after(()=>line.close())
 const sockets=[]
 globalThis.WebSocket=class extends WebSocket{constructor(url){super(url.replace(':'+port,':'+line.port),{origin,headers:{host:'127.0.0.1:'+port}});this.on('error',()=>{});sockets.push(this)}}
 let leave;globalThis.addEventListener=(_,fn)=>{leave=fn}
 t.after(()=>{leave?.();for(const s of sockets)s.terminate()})
 const {connect}=await import('../runtime/public/network.js')
 const c={frames:0,seats:[]}
 const link=connect(geo,s=>{
  if(s.lobby&&!c.asked){c.asked=true;c.room=s.session;link.join({team:0,name:'Test',size:1})}
  if(s.team!=null)c.seats.push(s.id)
  if(s.players){c.frames++;c.last=s;link.input({seq:++c.seq,round:s.round,f:1,r:0,yaw:0,pitch:0,weapon:1})}
 },(text,closed)=>{c.notice=text;c.closed=closed},'ws://127.0.0.1:'+port+'/v1/play/classic?session=new',{roomName:'Test',password:'correct horse'})
 c.seq=0
 await until(()=>c.last?.acks[0]>20&&/\d+ ms/.test(link.info()),'first moves')
 assert(Number(link.info().match(/(\d+) ms/)[1])>=110)
 const before=c.last.frame
 // Cut off, and nothing answers for a moment.
 line.refuse=true;line.cut()
 await until(()=>link.info()==='Reconnecting…','noticing the cut')
 await new Promise(r=>setTimeout(r,600))
 line.refuse=false
 let ack=c.seq,seen=c.frames
 await until(()=>c.frames>seen+20&&c.last.acks[0]>ack,'coming back')
 assert.deepEqual(c.seats,[0,0]);assert.equal(c.last.round,1);assert(c.last.frame>before)
 assert.equal(c.last.names[0],'Test');assert.equal(c.last.human[0],true)
 // Dead: nothing arrives, and neither side is told.
 line.dead=performance.now();ack=c.seq;seen=c.frames
 await until(()=>c.frames>seen+20&&c.last.acks[0]>ack,'replacing a dead connection',16000)
 assert.deepEqual(c.seats,[0,0,0]);assert(!c.closed,c.notice)
 // Others cannot walk in on it.
 const room='ws://127.0.0.1:'+port+'/v1/play/classic?session='+c.room.id
 const stranger=new WebSocket(room,{origin});await once(stranger,'open')
 stranger.send(JSON.stringify({geo,resume:'0'.repeat(32)}))
 assert.equal((await once(stranger,'close'))[0],4003)
 assert.equal(child.exitCode,null)
})
