import {unpackLoadout} from './profile-data.mjs'
import {sessions} from './sessions.mjs'
import {visitor,share} from './visitor.mjs'
import {tickTime,due} from './pace.mjs'
import {present,told} from './own-mod.mjs'
import {powers} from './public/mod-info.js'
import {identify,profileFor,choose,grant} from './profiles.mjs'
import {randomBytes} from 'node:crypto'
import {intent,consumeInput,validCommand} from './input.mjs'
import http from 'node:http'
import {gzip,gzipSync} from 'node:zlib'
import {promisify} from 'node:util'
import fs from 'node:fs'
import os from 'node:os'
import {WebSocketServer} from 'ws'
let wrtc=process.env.LIVE_MODE?null:(await import('@roamhq/wrtc')).default
import {snapshot} from './snapshot.mjs'
import {sender} from './public/delta.js'
import {Match,map} from './match.mjs'

import {pathToFileURL} from 'node:url'
const modeDir=process.env.RANGE_DIR
const mod=modeDir?await import(pathToFileURL(modeDir+'/rules.mjs')):null
if(mod)mod.validate((await import('./public/catalog.js')).shop)
const Range=mod?.Range
// A mod from docs/sdk.md: GAME_MODE=sdk/breakables.mjs, or the one in public/mod.js. It runs in a sandbox,
// and never in public matches.
// GAME_MODE=off plays the stock game, also where public/mod.js holds another.
const stock=process.env.GAME_MODE==='off'
const modeCode=!process.env.LIVE_MODE&&!Range&&!stock?fs.readFileSync(process.env.GAME_MODE||'public/mod.js','utf8'):''
if(process.env.GAME_MODE&&modeCode&&!present(modeCode))throw Error('GAME_MODE must export info and createMode')
const mode=present(modeCode)?await (await import('./sandbox.mjs')).sandbox(modeCode,{wasm:fs.readFileSync('public/quickjs.wasm')}):null
if(mode)console.log('Mod '+mode.info.name+' '+mode.info.version+' may '+(mode.info.uses.map(k=>powers[k]).join(', ')||'only watch')+'. '+mode.hash.slice(0,12))
const port=Number(process.env.PORT||8896)
const privateIP=/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/
const interfaces=Object.values(os.networkInterfaces()).flat().filter(a=>a.family==='IPv4'&&privateIP.test(a.address))
const addresses=interfaces.map(a=>a.address)
const live=process.env.LIVE_MODE
const lan=process.argv.includes('--lan')
if(live){
 if(lan||!process.send||!process.env.LIVE_ORIGIN||live!==(Range?'quickdraw':'classic'))throw Error('Invalid live room')
 process.once('disconnect',()=>process.exit())
}
const ip=lan?(process.env.LAN_IP||addresses[0]):'127.0.0.1'
if(lan&&!addresses.includes(ip))throw Error('Set LAN_IP to a local private IPv4 address')
const privateFlag=Range?'.range-private-'+port:'.community-private'
let code=lan?(process.env.ROOM_INVITE||(fs.existsSync(privateFlag)?randomBytes(16).toString('hex'):'')):''
const mask=interfaces.find(a=>a.address===ip)?.netmask.split('.')
function sameSubnet(remote){
 const parts=remote?.split('.')
 return parts?.length===4&&mask.every((m,i)=>(parts[i]&m)===(ip.split('.')[i]&m))
}
if(code&&!/^[a-f0-9]{32}$/.test(code))throw Error('Invalid invite')
const types={html:'text/html',js:'text/javascript',json:'application/json',bin:'application/octet-stream',jpg:'image/jpeg',png:'image/png',wav:'audio/wav',mp3:'audio/mpeg',ttf:'font/ttf',otf:'font/otf',css:'text/css',wasm:'application/wasm'}
const compress=promisify(gzip)
const textCache=new Map()
const missing=()=>null
async function serve(req,res,host){
 const name=req.url==='/'?'index.html':req.url.slice(1)
 const ext=name.split('.').pop()
 if(req.headers.host!==host||!['GET','HEAD'].includes(req.method)||!/^[a-zA-Z0-9.-]+$/.test(name)||!Object.hasOwn(types,ext)){
  res.writeHead(404);return res.end()
 }
 if(name==='index.html')identify(req,res)
 const zipped=/(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding']||'')
 let file=name==='hitboxes.json'?name:Range&&name==='range.js'?modeDir+'/view.js':'public/'+name
 const [source,packed]=await Promise.all([
  fs.promises.stat(file).catch(missing),
  zipped&&ext==='bin'?fs.promises.stat(name+'.gz').catch(missing):null
 ])
 if(!source?.isFile()){res.writeHead(404);return res.end()}
 const prepacked=packed?.isFile()&&packed.mtimeMs>=source.mtimeMs
 const small=zipped&&source.size>1024&&['js','html','json','css','wasm'].includes(ext)
 const tag='"'+source.size+'-'+source.mtimeMs+(prepacked||small?'-gz':'')+'"'
 res.setHeader('Vary','Accept-Encoding')
 res.setHeader('ETag',tag)
 res.setHeader('Cache-Control',/^[a-f0-9]{20}\./.test(name)?'max-age=31536000, immutable':'no-cache')
 if(req.headers['if-none-match']===tag){res.writeHead(304);return res.end()}
 if(prepacked||small)res.setHeader('Content-Encoding','gzip')
 let data
 if(small){
  if(textCache.get(name)?.tag!==tag){
   const bytes=fs.promises.readFile(file).then(compress)
   textCache.set(name,{tag,bytes})
   bytes.catch(()=>textCache.delete(name))
  }
  data=await textCache.get(name).bytes
 }else if(prepacked)file=name+'.gz'
 res.writeHead(200,{'Content-Type':types[ext],'Content-Length':data?.length??(prepacked?packed.size:source.size)})
 if(req.method==='HEAD'||data)return res.end(req.method==='HEAD'?undefined:data)
 if(res.destroyed)return
 const stream=fs.createReadStream(file)
 res.on('close',()=>stream.destroy())
 stream.on('error',()=>res.destroy())
 stream.pipe(res)
}
// Live rooms start on the WebSocket. Once seated, a browser can move its commands and snapshots to
// a data channel, which does not stall on lost packets. The parent says how to reach it, if at all.
let relay=null,fast=0
// Each takes the native library two or three threads.
const mostFast=40
if(live)process.on('message',async({ice})=>{
 if(!ice)return
 try{wrtc??=(await import('@roamhq/wrtc')).default;relay=ice}
 catch(error){console.error('WebSocket only',error.message)}
})
// Resolves once the peer has an address worth sending: a relayed one, or all there are.
const addressed=(pc,relayed)=>new Promise(resolve=>{
 const check=()=>{if(pc.iceGatheringState==='complete'||relayed&&/ typ relay/.test(pc.localDescription?.sdp))resolve()}
 pc.addEventListener('icecandidate',check)
 pc.addEventListener('icegatheringstatechange',check)
 setTimeout(resolve,3000).unref()
 check()
})
// Browsers may hide their own address behind a local name. Looking that up here is of no use.
const numbered=sdp=>sdp.split(/\r?\n|\r/).filter(l=>!l.startsWith('a=candidate:')||/^[\d.]+$|:/.test(l.split(' ')[4])).join('\r\n')
// Both listeners share the same simulation. Host and invite checks belong
// to the accepting interface, never to a host name supplied by a client.
const extraRooms=new Map()
// A full match can sit behind one address, and everybody in it may be coming back from a break.
const places=share(20)
const hosted=live&&sessions(live,map.geo,(session,remove)=>arena(mod,session.id,session,remove))
async function arena(mod,room=null,session,remove){
const Range=mod?.Range
const clients=new Set()
let retire
// A broken connection keeps its seat this long, so the player can come back to it.
const patience=20000
const broken=code=>code===1006||code===4100
// In public matches a seat is for somebody who plays.
const idleLimit=Number(process.env.IDLE_LIMIT)||600000
function listen(address){
 const wifi=address===ip&&lan
 const host=address+':'+port
 const server=http.createServer((req,res)=>{
 if(live){res.writeHead(404);return res.end()}
 if(wifi&&!sameSubnet(req.socket.remoteAddress)){res.writeHead(403);return res.end()}
 if(!wifi&&lan&&req.headers.host===host&&req.method==='POST'&&req.headers.origin==='http://'+host&&
    ['/community/private','/community/public'].includes(req.url)){
  if(process.env.ROOM_INVITE||seats.some(Boolean)){res.writeHead(409);return res.end()}
  const hide=req.url==='/community/private'
  if(hide!==!!code){
   try{
    if(hide)fs.writeFileSync(privateFlag,'private')
    else if(fs.existsSync(privateFlag))fs.unlinkSync(privateFlag)
   }catch{res.writeHead(500);return res.end()}
   code=hide?randomBytes(16).toString('hex'):''
   if(hide)for(const client of clients)if(client.lan)client.terminate()
   lobby()
  }
  res.writeHead(204);return res.end()
 }
 if(!wifi&&req.headers.host===host&&req.method==='GET'&&req.url==='/community/status'){
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
  return res.end(JSON.stringify({players:seats.filter(Boolean).length,capacity:seats.length||10,active:!!match,listed:!code}))
 }
 serve(req,res,host).catch(error=>{
  console.error('Asset delivery failed',error)
  if(res.headersSent)return res.destroy()
  res.writeHead(500);res.end()
 })
 })
 const sockets=new WebSocketServer({server,maxPayload:16384,...(live?{
   path:'/v1/play/'+live,
   verifyClient:({req})=>places.has(visitor(req))&&req.headers.origin===process.env.LIVE_ORIGIN&&req.headers.host===host&&
     (req.url==='/v1/play/'+live?clients.size<24:extraRooms.get(req.url)?.available()||hosted.allows(req.url))
 }:{})})
 sockets.on('connection',(s,req)=>{
  if(live){
   const leave=places.take(visitor(req))
   if(!leave)return s.terminate()
   s.once('close',leave)
  }
  if(live&&req.url!=='/v1/play/'+live)return (extraRooms.get(req.url)??hosted).accept(s,req,host,wifi)
  accept(s,req,host,wifi)
 })
 server.listen(port,address,()=>console.log('http://'+host+'/'))
}
let seats=[],match,world
const updates=sender()
// Allocate one solver per classic arena. A fresh match can recover from a trap.
let safeWorld
function arenaPhysics(){
 if(!safeWorld)return null
 if(!world||world.failed)try{
  world=safeWorld(map)
  console.log('OPhysics ready',world.statics,'static bodies',world.triangles,'terrain triangles')
 }catch(error){
  world=null
  console.error('Using sweep physics',error)
 }
 return world
}
if(!Range)try{
 safeWorld=(await import('./vphysics.mjs')).safeWorld
 arenaPhysics()
}catch(error){console.error('Using sweep physics',error)}
const send=(channel,obj)=>channel.send(JSON.stringify(obj))
const names=()=>seats.map((s,j)=>s?.name||'Bot '+(j+1))
function occupancy(){
 if(live&&process.connected&&!session?.private)process.send({room,name:session?.name,players:seats.filter(Boolean).length,capacity:seats.length||10,active:!!match})
}
function lobby(){
 occupancy()
 for(const s of clients)if(s.auth&&s.readyState===1&&!seats.includes(s))
  send(s,{lobby:true,session,live:!!live,fast:!!relay||undefined,range:mod?.lobby,mod:told(mode),privateRoom:!!code,canManage:lan&&!s.lan&&!process.env.ROOM_INVITE,profile:s.profile.data,size:seats.length/2,roster:seats.map(s=>s?.name||null),lan:s.lan,invite:lan&&!s.lan?'http://'+ip+':'+port+'/'+(code?'#'+code:''):undefined})
}
// Freeze only personal weapon finishes. Picked-up guns keep their own finish.
function startLoadout(a,s){
 const {models,skins,glove}=s.profile.data
 a.style={models,glove,skins:{...skins}}
 if(s.readyState===1)send(s,{roundSkins:a.style.skins,glove})
}
function updateProfile(s,award){
 s.profile.save()
 for(const other of clients)if(other.profile===s.profile&&other.readyState===1)
  send(other,{profile:s.profile.data,award})
}
function customize(s,change){
 if(Range)return send(s,{profile:s.profile.data})
 // Browser profiles already reflect the local choice. Do not echo entire
 // inventories for live customization requests.
 if(live){choose(s.profile.data,change);return}
 if(Date.now()<(s.nextStyle||0)||!choose(s.profile.data,change))return send(s,{profile:s.profile.data})
 s.nextStyle=Date.now()+100
 updateProfile(s)
}
function receive(s,i){
 if(!i||typeof i!=='object')return
 if(i.customize)return customize(s,i.customize)
 if(Number.isFinite(i.ping))return send(s.control,{pong:i.ping})
 if(seats.includes(s)){
  const id=seats.indexOf(s)
  if(Range&&(i.buy||i.drop||i.take!=null||i.radio!=null||i.toss||i.prime))return
  if(i.round===match.round&&typeof i.buy==='string'){
   if(!Number.isSafeInteger(i.tx)||i.tx<=s.tx)return
   s.tx=i.tx
   const error=match.buy(id,i.buy)
   return send(s.control,{receipt:true,error,key:i.buy,slot:match.players[id].weapon})
  }
  if(i.round===match.round&&(typeof i.drop==='string'||i.take!=null)){
   if(!Number.isSafeInteger(i.action)||i.action<=s.action)return
   s.action=i.action
   const error=i.take!=null?match.take(id,i.take):match.drop(id,i.drop)
   const a=match.players[id]
   return send(s.control,{equipment:true,error,round:match.round,slot:a.weapon,knife:!!a.knife,c4:!!a.c4,taken:i.take!=null})
  }
  if(i.round===match.round&&typeof i.chat==='string'){
   const chat=i.chat.slice(0,160).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').trim()
   if(!chat||Date.now()<s.chatAt)return
   s.chatAt=Date.now()+700
   if(match.say(id,chat))return
   const teamOnly=i.teamOnly===true,dead=!match.players[id].hp
   for(const [k,seat] of seats.entries()){
    if(teamOnly&&k%2!==id%2||dead&&match.players[k].hp&&!match.result)continue
    const target=seat?.control
    if(target&&[1,'open'].includes(target.readyState))send(target,{chat,from:id,round:match.round,teamOnly,dead})
   }
   return
  }
  if(i.round===match.round&&i.radio!=null){
   const msg=match.call(id,i.radio)
   if(msg)for(let k=id%2;k<seats.length;k+=2){
    const target=seats[k]?.control
    if(target&&[1,'open'].includes(target.readyState))send(target,msg)
   }
   return
  }
  if(i.round===match.round&&i.alt===true)return match.requestSecondary(id,i.code??match.players[id].loadout[match.players[id].weapon])
  if(i.round===match.round&&(typeof i.prime==='string'||i.prime===false))return match.prime(id,i.prime)
  if(i.round===match.round&&typeof i.toss==='string')return match.toss(id,i.toss,i.short===true)
  return intent(i,s,match.round)
 }
 if(typeof i.resume==='string')return resume(s,i)
 if(i.team!==0&&i.team!==1)return
 if(!seats.length){
  const size=Range?5:[1,2,3,4,5].includes(i.size)?i.size:2
  seats=Array(size*2).fill(null)
  match=new Match(size,Range?90:180,arenaPhysics(),Range?new Range():null,mode?.createMode)
  match.onKill=(id,code)=>{
   const client=seats[id]
   if(!client)return
   const award=grant(client.profile.data,code)
   if(award)updateProfile(client,{...award,serial:++client.serial})
  }
  startClock()
  match.spreadSeed=randomBytes(4).readUInt32LE()
 }
 s.pack=i.pack===true;s.delta=i.delta===true;s.token=randomBytes(16).toString('hex')
 const id=Range?seats.indexOf(null):seats.findIndex((other,j)=>!other&&j%2===i.team)
 if(id===-1)return send(s.control,{busy:true})
 // Apply the selection only after securing a seat, before the first snapshot.
 s.serial=0
 if(live&&!Range)s.profile.data=unpackLoadout(i.loadout)
 if(!Range&&i.model!=null&&i.model!==s.profile.data.models[i.team]&&choose(s.profile.data,{team:i.team,model:i.model}))updateProfile(s)
 seats[id]=s
 match.mode?.join(id)
 match.range?.join(match.players[id])
 startLoadout(match.players[id],s)
 s.seq=s.done=0;s.tx=0;s.action=0
 s.name=(typeof i.name==='string'?i.name:'').trim().replace(/[^\p{L}\p{N} ._-]/gu,'').slice(0,16)||'Player '+(id+1)
 send(s.control,{team:id%2,id,resume:s.token})
 lobby()
}
const holder=token=>typeof token==='string'?seats.find(s=>s?.token===token):undefined
// The same player on a new connection. The old one may not have noticed the break yet.
function resume(s,{resume:token,pack,delta}){
 const old=holder(token)
 if(!old)return s.close(4006)
 const id=seats.indexOf(old)
 for(const key of ['token','name','serial','seq','done','tx','action'])s[key]=old[key]
 s.pack=pack===true;s.delta=delta===true
 if(live)s.profile.data=old.profile.data
 seats[id]=s
 if(old.held){clearTimeout(old.held);old.profile.release()}else old.terminate()
 send(s.control,{team:id%2,id,resume:token})
 const {style}=match.players[id]
 send(s.control,{roundSkins:style?.skins??{},glove:style?.glove})
 lobby()
}
function vacate(s){
 const id=seats.indexOf(s)
 if(id>=0){
  match.players[id].style=undefined
  try{match.mode?.leave(id)}catch(error){console.error(error)}
  match.range?.leave(match.players[id])
  seats[id]=null
 }
 if(session&&!clients.size&&!seats.some(Boolean)){
  clearInterval(pulse)
  clearTimeout(clock)
  remove()
  if(!session.private&&process.connected)process.send({room,removed:true})
  return
 }
 if(id<0)return
 if(!seats.some(Boolean)){match?.physics?.reset();seats=[];match=null;clearTimeout(clock)}
 lobby()
}
function consume(s,data,motion=false){
 if(++s.count>200||typeof data!=='string'||data.length>1024)return s.close()
 let obj
 try{obj=JSON.parse(data)}catch{return}
 if(!validCommand(obj))return
 if(obj.got>(s.got||0)&&obj.got<=updates.latest)s.got=obj.got
 if(motion){
  if(Number.isFinite(obj.ping)&&s.motion.readyState==='open')return send(s.motion,{pong:obj.ping})
  intent(obj,s,match.round)
  return
 }
 if(obj.slow===true)return slow(s)
 try{receive(s,obj)}
 catch(error){console.error('Command failed',error);s.close(1011)}
}
// An error in one match ends that match. The other rooms of this host play on.
function collapse(error){
 console.error('Match stopped',error)
 clearTimeout(clock)
 for(const s of seats)if(s?.held){clearTimeout(s.held);s.held=null;s.profile.release()}
 seats=[];match=world=null
 for(const s of clients)s.close(4007)
 occupancy()
}
async function negotiate(s,offer){
 if(s.pc||s.control||offer.type!=='offer'||typeof offer.sdp!=='string')return s.close()
 const pc=s.pc=new wrtc.RTCPeerConnection({iceServers:[]})
 pc.ondatachannel=({channel:c})=>{
  if(s.pc!==pc||s.readyState!==1||!['control','motion'].includes(c.label)||s[c.label])return c.close()
  s[c.label]=c
  c.onmessage=e=>{
   if(s.pc!==pc||s.readyState!==1||s[c.label]!==c)return
   if(c.label==='motion'&&!seats.includes(s))return
   consume(s,e.data,c.label==='motion')
  }
  c.onclose=()=>{if(pc===s.pc)s.close(4100)}
 }
 pc.onconnectionstatechange=()=>{if(pc===s.pc&&pc.connectionState==='failed')s.close(4100)}
 await pc.setRemoteDescription(offer)
 if(s.pc!==pc)return
 await pc.setLocalDescription(await pc.createAnswer())
 for(let n=0;n<40&&s.pc===pc&&pc.iceGatheringState!=='complete';n++)await new Promise(r=>setTimeout(r,40))
 if(s.readyState===1&&s.pc===pc)send(s,{answer:pc.localDescription})
}
// Back to the WebSocket. The seat and the match go on.
function slow(s){
 if(!live||!s.pc)return
 const pc=s.pc;s.pc=null
 s.motion=s;fast--
 pc.close()
}
async function hasten(s,offer){
 if(!relay||s.pc||!seats.includes(s)||fast>=mostFast||(s.offers=(s.offers||0)+1)>4||offer?.type!=='offer'||typeof offer.sdp!=='string')return
 const pc=s.pc=new wrtc.RTCPeerConnection(relay),mine=()=>s.pc===pc
 fast++
 const end=()=>{if(mine())slow(s)}
 const late=setTimeout(()=>{if(s.motion===s)end()},10000).unref()
 pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState))end()}
 pc.ondatachannel=({channel:c})=>{
  if(!mine()||c.label!=='motion'||s.motion!==s)return c.close()
  clearTimeout(late)
  s.motion=c
  c.onmessage=e=>{if(mine()&&s.readyState===1&&seats.includes(s))consume(s,e.data,true)}
  c.onclose=end
 }
 try{
  await pc.setRemoteDescription({type:'offer',sdp:numbered(offer.sdp)})
  await pc.setLocalDescription(await pc.createAnswer())
  await addressed(pc,relay.iceTransportPolicy==='relay')
  if(!mine()||s.readyState!==1)return
  const {sdp}=pc.localDescription
  // The relay did not reply. The browser may ask again.
  if(!sdp.includes('a=candidate:'))throw Error('No address')
  send(s,{answer:{type:'answer',sdp}})
 }catch{if(mine()){end();if(s.readyState===1)send(s,{refused:true})}}
}
function accept(s,req,host,wifi){
 if(req.headers.host!==host||req.headers.origin!==(live?process.env.LIVE_ORIGIN:'http://'+host)||clients.size>=24)return s.close()
 if(wifi&&!sameSubnet(req.socket.remoteAddress))return s.close()
 if(live){
   delete req.headers.cookie
   const handshake=setTimeout(()=>{if(!s.auth&&s.readyState===1)s.terminate()},5000).unref()
   const waiting=setTimeout(()=>{if(!seats.includes(s)&&s.readyState===1)s.close(4002)},120000).unref()
   s.once('close',()=>{clearTimeout(handshake);clearTimeout(waiting)})
 }
 clients.add(s);s.lan=wifi
 s.count=0;s.alive=true
 s.on('pong',data=>{
  s.alive=true
  if(s.sentAt&&String(s.sentAt)===data.toString()){
   const rtt=Math.max(0,Date.now()-s.sentAt)
   s.rtt=Math.min(200,s.rtt==null?rtt:.8*s.rtt+.2*rtt)
   s.sentAt=0
  }
 })
 s.on('message',raw=>{
  if(s.control===s){
   const text=String(raw)
   if(!live||!text.startsWith('{"offer":'))return consume(s,text)
   if(++s.count>200)return s.close()
   try{hasten(s,JSON.parse(text).offer)}catch{}
   return
  }
  if(++s.count>150)return s.close()
  let obj
  try{obj=JSON.parse(raw)}catch{return}
  if(!s.auth){
   if((wifi&&code&&obj?.code!==code)||obj?.geo!==map.geo)return s.close(4001)
   if(obj.resume!=null&&!holder(obj.resume))return s.close(4006)
   if(s.loading)return
   s.loading=true
   profileFor(req).then(record=>{
    if(s.readyState!==1)return record.release()
    s.profile=record;s.auth=true;lobby()
   }).catch(()=>s.close(1011))
   return
  }
  if(obj?.customize)return customize(s,obj.customize)
  if(!live&&obj?.offer)negotiate(s,obj.offer).catch(()=>{if(s.readyState===1&&s.pc&&s.control!==s)send(s,{failed:true})})
  if(obj?.direct&&!seats.includes(s)){
   const pc=s.pc;s.pc=null;pc?.close()
   s.control=s.motion=s
   send(s,{direct:true})
  }
 })
 s.on('error',()=>s.terminate())
 s.on('close',code=>{
  clients.delete(s)
  if(!clients.size&&retire)retire()
  if(live)slow(s)
  const pc=s.pc;s.pc=null;pc?.close()
  if(broken(code)&&seats.includes(s)&&!retire){
   s.held=setTimeout(()=>{s.held=null;s.profile.release();vacate(s)},patience)
   return
  }
  s.profile?.release()
  vacate(s)
 })
}
let seconds=0
const pulse=setInterval(()=>{
 seconds++
 if(seconds%2===0)occupancy()
 for(const s of clients){
  s.count=0
  if(seconds%10===0){
   if(!s.alive){s.terminate();continue}
   s.alive=false
  }
  if(live&&seats.includes(s)){
   const {yaw,pitch,f,r,fire,jump,use,weapon}=s.newest||{},now=[yaw,pitch,f,r,fire,jump,use,weapon].join()
   if(now!==s.doing){s.doing=now;s.busyAt=Date.now()}
   else if(Date.now()-s.busyAt>idleLimit){s.close(4008);continue}
  }
  if(seconds%2===0&&s.readyState===1){s.sentAt=Date.now();s.ping(String(s.sentAt))}
 }
},1000)
function tick(){
 if(!match)return
 const now=Date.now()
 match.step(seats.map((s,j)=>consumeInput(s,match.players[j],match.round,now)))
 if(match.frame===0)for(const a of match.players)if(seats[a.id])startLoadout(a,seats[a.id])
 if(!due(match))return
 // Each side gets its own, without the enemies it cannot know about.
 const human=seats.map(Boolean),acks=seats.map(s=>s?.done||0),views=[],packed=new Map()
 const press=text=>{if(!packed.has(text))packed.set(text,gzipSync(text,{level:1}));return packed.get(text)}
 updates.next()
 for(const [j,s] of seats.entries()){
  if(!s||s.readyState!==1)continue
  const channel=match.result||match.frame===0?s.control:s.motion
  if(channel&&(channel===s||channel.readyState==='open')&&channel.bufferedAmount<65536){
   const view=views[j%2]??=snapshot(match,names(),human,acks,j%2)
   const text=s.delta?updates.wire(j%2,view,s.got):view
   try{channel.send(s.pack?press(text):text)}catch{live&&s.pc?slow(s):s.close(4100)}
  }
 }
}
let clock
function startClock(){
 clearTimeout(clock)
 let next=performance.now()
 const mine=match
 const run=()=>{
  const now=performance.now()
  // Skip time lost to a pause.
  if(now-next>100)next=now
  try{while(next<=now&&match===mine){next+=tickTime(match);tick()}}catch(error){return collapse(error)}
  if(match===mine)clock=setTimeout(run,Math.max(0,next-performance.now()))
 }
 clock=setTimeout(run)
}
if(!room){
 listen('127.0.0.1')
 if(lan)listen(ip)
}
return {accept,holds:token=>!!holder(token),available:()=>!retire&&clients.size<24,drain(done){
 retire=done
 if(!clients.size)done()
},resume(){retire=null},dispose(){
 clearInterval(pulse)
 clearTimeout(clock)
 for(const s of seats)if(s?.held)clearTimeout(s.held)
 seats=[]
 for(const client of clients)client.terminate()
}}
}
if(live==='quickdraw'){
 // The parent supplies validated data through IPC. Only the bundled rules execute.
 const {preset}=await import('../pages/preset.js')
 const {isPresetRoom,presetLimit}=await import('../pages/live.js')
 const {shop}=await import('./public/catalog.js')
 let queue=Promise.resolve()
 process.on('message',message=>{
  if(!message.presets)return
  queue=queue.then(async()=>{
   const next=new Map()
   for(const {room,preset:config} of message.presets.slice(0,presetLimit)){
    if(!isPresetRoom(room))continue
    const rules=mod.createRules(preset(config,Object.keys(shop)))
    rules.validate(shop)
    next.set('/v1/play/quickdraw?room='+room,{room,rules})
   }
   for(const [key,item] of extraRooms){
    if(next.has(key)){item.resume();continue}
    item.drain(()=>{
     extraRooms.delete(key)
     item.dispose()
    })
   }
   for(const [key,{rules,room}] of next)if(!extraRooms.has(key)&&extraRooms.size<presetLimit*2)
    extraRooms.set(key,await arena(rules,room))
  }).catch(()=>console.warn('Rejected preset update'))
 })
}
await arena(mod)
if(live==='quickdraw')process.send({ready:true})
