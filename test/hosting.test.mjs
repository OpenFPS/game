// One visitor, one bad message or one broken mod must not spoil a host for everybody else.
import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import WebSocket from 'ws'
import {visitor,share} from '../runtime/visitor.mjs'
const origin='http://127.0.0.1:8091',{geo}=JSON.parse(readFileSync('runtime/public/map.json'))
const pause=ms=>new Promise(r=>setTimeout(r,ms))
async function until(check,what,ms=9000){
 for(const end=performance.now()+ms;performance.now()<end;await pause(20))if(check())return
 assert.fail('Timed out: '+what)
}
async function host(t,env){
 const probe=net.createServer().listen(0,'127.0.0.1');await once(probe,'listening')
 const {port}=probe.address();probe.close();await once(probe,'close')
 const child=fork('server.mjs',[],{cwd:'runtime',env:{...process.env,PORT:port,...env},silent:true})
 t.after(()=>child.kill())
 const h={child,port,log:'',url:'ws://127.0.0.1:'+port+(env.LIVE_MODE?'/v1/play/classic':'/')}
 child.stdout.on('data',d=>h.log+=d);child.stderr.on('data',d=>h.log+=d)
 await until(()=>h.log.includes('http://'),'server start '+h.log)
 h.connect=async(path='',address)=>{
  const s=new WebSocket(h.url+path,{origin:env.LIVE_MODE?origin:'http://127.0.0.1:'+port,headers:address?{'CF-Connecting-IP':address}:{}})
  s.heard=[];s.on('message',(d,binary)=>{if(!binary)s.heard.push(JSON.parse(d))})
  s.over=new Promise(r=>{s.on('error',()=>r('refused'));s.on('close',r)})
  await Promise.race([once(s,'open').catch(()=>{}),s.over])
  t.after(()=>s.terminate())
  return s
 }
 h.play=async(team=0,address,path='',hello={},more={})=>{
  const s=await h.connect(path,address)
  s.send(JSON.stringify({geo,...hello}))
  await until(()=>s.heard.some(m=>m.lobby),'lobby')
  s.send('{"direct":true}')
  await until(()=>s.heard.some(m=>m.direct),'the socket')
  s.send(JSON.stringify({team,name:'Test',size:1,...more}))
  await until(()=>s.heard.some(m=>m.team!=null),'a seat')
  await until(()=>s.heard.some(m=>m.players),'a snapshot')
  return s
 }
 return h
}
const live={LIVE_MODE:'classic',LIVE_ORIGIN:origin}
test('visitors are told apart by address, and a household counts as one',()=>{
 const who=address=>visitor({headers:{'cf-connecting-ip':address}})
 assert.equal(visitor({headers:{}}),null);assert.equal(who('nonsense'),null);assert.equal(who('1.2.3.4, 5.6.7.8'),null)
 assert.equal(who('203.0.113.9'),'203.0.113.9')
 assert.equal(who('2001:db8:0:1::5'),who('2001:0db8:0000:0001:aaaa:bbbb:cccc:dddd'))
 assert.notEqual(who('2001:db8:0:1::5'),who('2001:db8:0:2::5'))
 assert.equal(who('::1'),'0:0:0:0')
 const two=share(2),a=two.take('a'),b=two.take('a')
 assert(!two.take('a'));assert(two.take('b'));a();a();assert(two.has('a'));two.take('a');assert(!two.has('a'));b();assert(two.has('a'))
 for(let n=0;n<9;n++)assert(two.take(null))
})
test('one visitor cannot fill the connections or rooms of a host',{timeout:30000},async t=>{
 const h=await host(t,live),mine='203.0.113.1',sockets=[]
 for(let n=0;n<20;n++)sockets.push(await h.connect('',mine))
 assert.equal(await (await h.connect('',mine)).over,'refused')
 const friend=await h.connect('','203.0.113.2');assert.equal(friend.readyState,1)
 for(const s of sockets.splice(0))s.close()
 await pause(200)
 for(let n=0;n<2;n++)await h.play(0,mine,'?session=new',{roomName:'Room '+n})
 const third=await h.connect('?session=new',mine)
 third.send(JSON.stringify({geo,roomName:'Third'}))
 assert.equal(await third.over,4004)
 await h.play(0,'203.0.113.3','?session=new',{roomName:'Somebody else'})
 assert.equal(h.child.exitCode,null)
})
test('floods and nonsense close one connection, not the match',{timeout:40000},async t=>{
 const h=await host(t,live)
 if(existsSync('runtime/node_modules/@roamhq/wrtc'))h.child.send({ice:{iceServers:[]}})
 const good=await h.play(0,undefined,'',{},{size:2})
 const flood=await h.connect()
 flood.send(JSON.stringify({geo}));await until(()=>flood.heard.some(m=>m.lobby),'lobby');flood.send('{"direct":true}')
 await until(()=>flood.heard.some(m=>m.direct),'the socket')
 for(let n=0;n<400;n++)flood.send('{"offer":{"type":"offer","sdp":"'+'x'.repeat(9000)+'"}}')
 await Promise.race([flood.over,pause(5000).then(()=>assert.fail('The flood was let through'))])
 const sdp='v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\na=group:BUNDLE 0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nc=IN IP4 0.0.0.0\r\na=ice-ufrag:abcd\r\na=ice-pwd:abcdefghijklmnopqrstuvwx\r\na=fingerprint:sha-256 '+Array(32).fill('AA').join(':')+'\r\na=setup:actpass\r\na=mid:0\r\na=sctp-port:5000\r\na=candidate:1 1 udp 1 metadata.internal 80 typ host\r\n'
 const junk=['','null','[]','7','"x"','{','{"round":1}','{"team":1,"loadout":"[]","name":{}}','{"team":"0"}','{"resume":5}','{"customize":"x"}','{"customize":{"glove":"x","team":0,"model":1e9}}','{"round":1,"buy":"__proto__","tx":1}',
  '{"round":1,"take":"constructor","action":1}','{"round":1,"drop":"","action":9007199254740991}','{"round":1,"radio":1e9}','{"round":1,"radio":"0"}','{"round":1,"alt":true,"code":"__proto__"}','{"round":1,"prime":"toString"}','{"round":1,"toss":"constructor"}',
  '{"round":1,"chat":"\\u202e"}','{"ping":1e999}','{"slow":true}','{"direct":true}','{"offer":null}','{"offer":{"type":"offer","sdp":5}}',...[0,40,150,300,sdp.length].map(n=>JSON.stringify({offer:{type:'offer',sdp:sdp.slice(0,n)+(n%2?'\0':'\n')}}))]
 for(let round=0;round<4;round++){
  const s=round%2?await h.play(1,undefined,'',{},{size:2}).catch(()=>h.connect()):await h.connect()
  for(const text of round%2?junk:[...junk].reverse()){if(s.readyState!==1)break;s.send(text)}
  s.send(Buffer.from([0,255,1]))
  await pause(400);s.terminate()
 }
 const frames=good.heard.length
 await until(()=>good.heard.length>frames+30,'the match going on')
 assert.equal(h.child.exitCode,null);assert(!h.log.includes('Command failed'),h.log)
})
test('a broken mod ends its match with a reason, and the host plays on',{timeout:30000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mod-'));t.after(()=>rmSync(dir,{recursive:true}))
 const file=join(dir,'mode.mjs')
 writeFileSync(file,`export const info={name:'Broken',version:'1.0.0',uses:['chat']}
export const createMode=api=>({
  tick(){if(api.match.frame===40)for(;;);},
  leave(){throw Error('leaving')},
  say(player,text){if(text==='break')throw Error('chat trouble')}})`)
 const h=await host(t,{GAME_MODE:pathToFileURL(file).pathname})
 for(let n=0;n<2;n++){
  const s=await h.play()
  assert.equal(await s.over,4007)
 }
 assert.match(h.log,/Mode hook tick\(\) failed: The mod used more time/)
 const s=await h.play()
 s.send(JSON.stringify({round:1,chat:'break'}))
 assert.equal(await s.over,1011)
 assert.match(h.log,/Mode hook say\(\) failed: chat trouble/);assert.match(h.log,/Mod Broken 1.0.0 may read chat/)
 await h.play()
 assert.equal(h.child.exitCode,null)
})
test('a seat nobody uses is given up',{timeout:40000},async t=>{
 const h=await host(t,{...live,IDLE_LIMIT:'3000'})
 const away=await h.play(0),busy=await h.play(1)
 let seq=0;const walk=setInterval(()=>busy.send(JSON.stringify({seq:++seq,round:1,yaw:seq/50,pitch:0,f:1})),16)
 t.after(()=>clearInterval(walk))
 assert.equal(await Promise.race([away.over,pause(9000)]),4008)
 assert.equal(busy.readyState,1)
})
