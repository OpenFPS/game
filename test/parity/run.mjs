// Play the recorded match through one connection: node test/parity/run.mjs <path> <players> [file]
// With no players, ten bots play on their own.
import {until,breathe,freezeClock,watch,trace,tick,reached,receive} from './world.mjs'
import {register} from 'node:module'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createServer} from 'node:net'
import {once} from 'node:events'
import Socket from 'ws'
import {length,sent} from './script.mjs'
const [path,count,file]=process.argv.slice(2),players=Number(count)
// Another checkout can stand in for this one: compare.mjs plays the same match on older code.
const root=new URL(process.env.PARITY_ROOT??'../../',import.meta.url)
// Turn player 0 a hair at this tick, to show that the comparison notices.
const slip=Number(process.env.PARITY_SLIP??-1)
register(new URL('resolve.mjs',import.meta.url))
// Browser workers fetch their files. Node only does that over HTTP.
const web=globalThis.fetch
// A fork's own game would play another match than the recorded one, so it stays out.
globalThis.fetch=async(url,...more)=>new URL(url).protocol==='file:'?new Response(/\/runtime\/public\/mod\.js$/.test(new URL(url).pathname)?'':readFileSync(new URL(url))):web(url,...more)
process.chdir(new URL('runtime/',root).pathname)
const {Match,map}=await import(new URL('runtime/match.mjs',root))
watch(Match,!!file,players>0)
const hello=id=>({team:id,size:1,name:'P'+id,model:0})
// Each path gives: post(id, messages) for what a browser sends, and done().
const paths={
 // No connection at all: what the others are compared with.
 async direct(){
  const {intent,consumeInput}=await import(new URL('runtime/input.mjs',root))
  const {safeWorld}=await import(new URL('runtime/vphysics.mjs',root))
  const m=new Match(players?1:5,180,safeWorld(map)),seats=m.players.map(a=>a.id<players?{seq:0}:null)
  freezeClock()
  const {blank}=await import(new URL('runtime/profile-data.mjs',root))
  const {models,skins,glove}=blank()
  const dress=()=>{for(const a of m.players)if(seats[a.id])a.style={models,glove,skins}}
  dress()
  const go=()=>{m.step(seats.map((s,j)=>s&&consumeInput(s,m.players[j],m.round)));if(!m.frame)dress();setTimeout(go,1000/60)}
  setTimeout(go)
  return {post(id,messages){
   for(const i of messages){
    receive(i)
    if(i.seq!=null)intent(i,seats[id],m.round)
    else if(i.buy)m.buy(id,i.buy)
    else if(i.drop)m.drop(id,i.drop)
    else if(i.alt)m.requestSecondary(id,i.code??m.players[id].loadout[m.players[id].weapon])
    else if(i.prime)m.prime(id,i.prime)
    else if(i.toss)m.toss(id,i.toss,i.short===true)
    else if(i.radio!=null)m.call(id,i.radio)
   }
  }}
 },
 async solo(){
  globalThis.self={};globalThis.postMessage=m=>{if(m.ready)ready=true;if(m.team!=null)seated=true}
  let ready=false,seated=false
  await import(new URL('pages/solo/worker.js',root))
  await until(()=>ready,'the worker')
  const post=data=>{const i=structuredClone(data);receive(i);self.onmessage({data:i})}
  post({mode:'classic'})
  freezeClock()
  post({join:hello(0)})
  return {post:(id,messages)=>messages.forEach(post)}
 },
 public:()=>node('ws',true),
 'public-rtc':()=>node('rtc',true),
 lan:()=>node('rtc'),
 'lan-ws':()=>node('ws'),
 friends:()=>friends(true),
 relay:()=>friends(false),
 codes:()=>friends(false,true)
}
// The browser's side of the network, in Node.
async function browser(host,origin){
 globalThis.WebSocket=class extends Socket{constructor(url,protocol){super(url,protocol,{origin})}}
 globalThis.addEventListener=()=>{}
 globalThis.location={host,hash:'',href:origin+'/dust2/'}
 const part=()=>({setAttribute(){},append(){},select(){},querySelector:part})
 globalThis.document={querySelector:q=>q==='#leave'?null:part(),createElement:part}
}
// Stay on this computer, and hand out complete offers so that nobody has to poll for them.
async function wires(){
 const wrtc=(await import(pathToFileURL(new URL('runtime/node_modules/@roamhq/wrtc/lib/index.js',root).pathname))).default
 const Native=wrtc.RTCPeerConnection
 wrtc.RTCPeerConnection=globalThis.RTCPeerConnection=class extends Native{
  constructor(){super({iceServers:[]})}
  async setLocalDescription(d){await super.setLocalDescription(d);await until(()=>this.iceGatheringState==='complete','ICE')}
 }
}
async function node(kind,live){
 const probe=createServer().listen(0,'127.0.0.1');await once(probe,'listening')
 const {port}=probe.address();probe.close();await once(probe,'close')
 const host='127.0.0.1:'+port,origin=live?'https://parity.test':'http://'+host
 for(const k of ['RANGE_DIR','GAME_MODE','ROOM_INVITE'])delete process.env[k]
 if(!process.env.PARITY_ROOT)process.env.GAME_MODE='off'
 process.env.PORT=port
 if(live){process.env.LIVE_MODE='classic';process.env.LIVE_ORIGIN=origin;process.send=()=>{};process.connected=true}
 await wires();await browser(host,origin)
 const log=console.log;let up=false
 console.log=(...a)=>{up||=String(a[0]).startsWith('http://')}
 await import(new URL('runtime/server.mjs',root))
 await until(()=>up,'the server');console.log=log
 if(live&&kind==='rtc'){process.emit('message',{ice:{iceServers:[]}});await breathe()}
 const {connect}=await import(new URL('runtime/public/network.js',root))
 const links=Array.from({length:players},(_,id)=>{
  const c={}
  c.link=connect(map.geo,m=>{if(m.lobby)c.lobby=true;if(m.team!=null)c.seat=m.id},(text,over)=>{if(over)c.over=text},live?'ws://'+host+'/v1/play/classic':undefined)
  return c
 })
 await until(()=>links.every(c=>c.lobby),'the lobby')
 freezeClock()
 for(const [id,c] of links.entries()){c.link.join({...hello(id),mode:kind});await until(()=>c.seat===id,'seat '+id)}
 const usual=()=>links.every(c=>c.link.info().startsWith(kind==='rtc'?'WebRTC':'WebSocket'))
 await until(usual,'the intended connection')
 return {post(id,messages){
  const c=links[id];if(c.over)throw Error(c.over)
  for(const m of messages)m.seq==null?c.link.command(m):c.link.input(m)
 },check:usual}
}
async function friends(direct,codes){
 await wires()
 const {broker}=await import(process.env.PARITY_BROKER??new URL('broker.mjs',import.meta.url).href)
 const hub=codes?{}:await broker();await browser('parity.test',hub.origin??'https://parity.test')
 // One worker at most lives in this process, as itself.
 globalThis.Worker=class{
  constructor(){
   globalThis.self={};globalThis.postMessage=data=>this.onmessage({data})
   this.waiting=[]
   import(new URL('pages/solo/peer-worker.js',root))
  }
  postMessage(m){self.onmessage({data:structuredClone(m)})}
 }
 const {friends:meet}=await import(new URL('pages/solo/peers.js',root))
 const sides=[];let invite
 const serverless=codes&&await import(new URL('pages/solo/direct.js',root)),room=codes&&serverless.host()
 for(let id=0;id<players;id++){
  const c={};sides.push(c)
  let own=room
  if(codes&&id){
   own=await serverless.join(await room.invite());const admitted=room.accept(own.reply);await own.opened
   admitted.catch(error=>{c.over=error.message})
  }
  c.link=meet(codes?{key:id?'direct':'new',room:own}:{url:hub.url,key:id?new URL(invite).hash.slice(1):'new',direct},'classic',m=>{
   if(m.lobby){c.lobby=true;invite=m.invite??invite}
   if(m.team!=null)c.seat=m.id
  },(text,over)=>{if(over)c.over=text})
  await until(()=>{if(c.over)throw Error(c.over);return c.lobby&&(id===0||c.link.info().startsWith(direct||codes?'P2P':'Relay'))},'friend '+id)
 }
 freezeClock()
 for(const [id,c] of sides.entries()){c.link.join(hello(id));await until(()=>c.seat===id,'seat '+id)}
 return {post(id,messages){
  const c=sides[id];if(c.over)throw Error(c.over)
  for(const m of messages)m.seq==null?c.link.command(m):c.link.input(m)
 },check:()=>players<2||sides[1].link.info().startsWith(direct||codes?'P2P':'Relay')}
}
const link=await paths[path]()
// Solo plays its first tick on joining. Let everybody do that one without commands.
if(!trace.steps)tick()
const did={}
while(trace.steps<length){
 const n=trace.steps,{round,frame}=trace.match
 for(let id=0;id<players;id++){
  const messages=sent(n,id,{round,frame}).map((m,k)=>({...m,mark:(n*8+k)*2+id+1,...n===slip&&!id&&m.seq?{yaw:m.yaw+1e-6}:{}}))
  link.post(id,messages)
  await until(()=>messages.every(m=>reached(m.mark)),`tick ${n} of player ${id}`,()=>link.post(id,messages.slice(-1)))
 }
 if(n%50===0)await breathe()
 tick()
 const m=trace.match
 for(const p of m.players){
  if(p.fired===m.frame&&m.frame)did[p.id+' '+p.firedCode]=(did[p.id+' '+p.firedCode]||0)+1
  if(!p.hp)did['died '+p.id]=1
 }
 for(const g of m.thrown)if(g.born===m.frame)did[g.owner+' threw '+g.kind]=1
 for(const d of m.drops)did['dropped '+d.code]=1
 if(m.bomb)did.planted=1
 if(m.result)did[m.result]=1
 for(const p of m.players){
  if(m.frame&&p.hurtFrame===m.frame)did['hurt '+p.id]=1
  if(p.blind)did['blinded '+p.id]=1
  if(p.reload)did.reloaded=1
  if(p.landedAt===m.frame&&p.hurtFrame===m.frame)did['fell '+p.id]=1
 }
 if(Object.keys(m.debris).length)did['props moved']=1
 // More marks than pellets: some went in and out again.
 if(m.impacts.filter(i=>i[1]===m.frame).length>2&&m.players.some(p=>p.fired===m.frame&&p.firedCode==='awp'))did['through a wall']=1
}
if(link.check&&!link.check())throw Error('Not connected the intended way at the end')
if(file)writeFileSync(file,gzipSync(trace.states.join('\n'),{level:1}))
process.stdout.write(JSON.stringify({path,players,hashes:trace.hashes,did})+'\n',()=>process.exit(0))
